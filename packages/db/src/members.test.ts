import { and, eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import {
  getMemberStore,
  getMemberStoresActivity,
  listMemberStores,
  maxStoresPerOwner,
} from "./dashboard.ts";
import {
  acceptStoreInvite,
  changeStoreMemberRole,
  createStoreInvite,
  getStoreInvite,
  listStoreTeam,
  maxStoreTeamSize,
  removeStoreMember,
  revokeStoreInvite,
  storeInviteLifetimeMs,
  transferStoreOwnership,
} from "./members.ts";
import { storeInvites, storeMembers, stores, users } from "./schema/index.ts";
import { canStoreRole, type StorePermission } from "./store-roles.ts";
import { createTestDb } from "./testing.ts";
import { deleteClerkUser, ensureUser, mergeClerkUsers } from "./users.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

const kickflip = await getMemberStore(db, "user_test", "kickflip");
assert.ok(kickflip);
const kickflipId = kickflip.id;

function clerkUser(id: string) {
  return {
    id,
    first_name: null,
    last_name: null,
    image_url: "",
    primary_email_address_id: null,
    email_addresses: [],
    updated_at: Date.now(),
  };
}

async function addUser(id: string, email: string) {
  await db.insert(users).values({ id, email, name: id }).onConflictDoNothing();
}

async function invite(
  email: string,
  role: "admin" | "staff",
  options: { now?: Date } = {},
) {
  const result = await createStoreInvite(db, kickflipId, {
    email,
    role,
    invitedBy: "user_test",
    now: options.now,
  });
  assert.equal(result.error, undefined);
  assert.ok("token" in result && result.token);
  return result.token;
}

describe("store roles", () => {
  const ownerOnly: StorePermission[] = [
    "payments",
    "domain",
    "developers",
    "archive",
    "transfer",
  ];

  test("keeps payments, the domain, developer keys, archiving and transfers to the owner", () => {
    for (const permission of ownerOnly) {
      assert.equal(canStoreRole("owner", permission), true, permission);
      assert.equal(canStoreRole("admin", permission), false, permission);
      assert.equal(canStoreRole("staff", permission), false, permission);
    }
  });

  test("keeps settings, money and the team away from staff", () => {
    for (const permission of [
      "settings",
      "team",
      "refunds",
      "analytics",
      "overview",
      "discounts",
      "giftCards",
      "storefront",
      "shipping",
    ] as const) {
      assert.equal(canStoreRole("admin", permission), true, permission);
      assert.equal(canStoreRole("staff", permission), false, permission);
    }
    for (const permission of [
      "orders",
      "products",
      "inventory",
      "collections",
      "customers",
      "reviews",
    ] as const) {
      assert.equal(canStoreRole("staff", permission), true, permission);
    }
  });
});

describe("store invites", () => {
  test("adds the invited person with their role once they accept", async () => {
    await addUser("user_staff", "staff@example.com");
    const token = await invite("Staff@Example.com", "staff");

    const pending = await getStoreInvite(db, token);
    assert.equal(pending?.status, "open");
    assert.equal(pending?.email, "staff@example.com");
    assert.equal(pending?.storeSlug, "kickflip");
    assert.equal(await getMemberStore(db, "user_staff", "kickflip"), undefined);

    const accepted = await acceptStoreInvite(db, token, {
      userId: "user_staff",
      verifiedEmails: ["STAFF@example.com"],
    });
    assert.deepEqual(accepted, { slug: "kickflip" });

    const store = await getMemberStore(db, "user_staff", "kickflip");
    assert.equal(store?.role, "staff");
    assert.equal((await getStoreInvite(db, token))?.status, "accepted");
    assert.deepEqual(
      await acceptStoreInvite(db, token, {
        userId: "user_staff",
        verifiedEmails: ["staff@example.com"],
      }),
      { error: "used" },
    );
  });

  test("works for someone who signs up after the invite was sent", async () => {
    const token = await invite("new-hire@example.com", "admin");
    const result = await acceptStoreInvite(db, token, {
      userId: "user_new_hire",
      verifiedEmails: ["new-hire@example.com"],
    });
    assert.deepEqual(result, { slug: "kickflip" });
    assert.equal(
      (await getMemberStore(db, "user_new_hire", "kickflip"))?.role,
      "admin",
    );
  });

  test("refuses a signed-in user whose verified emails don't include the invited one", async () => {
    await addUser("user_stranger", "stranger@example.com");
    const token = await invite("intended@example.com", "staff");
    const result = await acceptStoreInvite(db, token, {
      userId: "user_stranger",
      verifiedEmails: ["stranger@example.com"],
    });
    assert.deepEqual(result, { error: "email-mismatch" });
    assert.equal(
      await getMemberStore(db, "user_stranger", "kickflip"),
      undefined,
    );
  });

  test("refuses an expired, revoked or unknown token", async () => {
    const issued = new Date("2026-01-01T00:00:00Z");
    const expired = await invite("late@example.com", "staff", { now: issued });
    assert.deepEqual(
      await acceptStoreInvite(db, expired, {
        userId: "user_late",
        verifiedEmails: ["late@example.com"],
        now: new Date(issued.getTime() + storeInviteLifetimeMs + 1),
      }),
      { error: "expired" },
    );

    const revokedToken = await invite("revoked@example.com", "staff");
    const [row] = await db
      .select({ id: storeInvites.id })
      .from(storeInvites)
      .where(
        and(
          eq(storeInvites.email, "revoked@example.com"),
          eq(storeInvites.storeId, kickflipId),
        ),
      );
    assert.ok(row);
    assert.equal(await revokeStoreInvite(db, kickflipId, row.id), true);
    assert.deepEqual(
      await acceptStoreInvite(db, revokedToken, {
        userId: "user_revoked",
        verifiedEmails: ["revoked@example.com"],
      }),
      { error: "used" },
    );

    assert.deepEqual(
      await acceptStoreInvite(db, "not-a-token", {
        userId: "user_revoked",
        verifiedEmails: ["revoked@example.com"],
      }),
      { error: "not-found" },
    );
  });

  test("replaces an open invite for the same email so only the newest link works", async () => {
    const first = await invite("twice@example.com", "staff");
    const second = await invite("twice@example.com", "admin");
    assert.equal((await getStoreInvite(db, first))?.status, "revoked");
    assert.equal((await getStoreInvite(db, second))?.status, "open");
  });

  test("refuses to invite someone already on the team", async () => {
    const result = await createStoreInvite(db, kickflipId, {
      email: "staff@example.com",
      role: "admin",
      invitedBy: "user_test",
    });
    assert.deepEqual(result, { error: "member" });
  });

  test("caps a team's members and open invites", async () => {
    await ensureUser(db, "user_big_team");
    const [store] = await db
      .insert(stores)
      .values({ slug: "big-team", name: "Big Team", ownerId: "user_big_team" })
      .returning({ id: stores.id });
    assert.ok(store);
    for (let index = 0; index < maxStoreTeamSize; index += 1) {
      const result = await createStoreInvite(db, store.id, {
        email: `person-${index}@example.com`,
        role: "staff",
        invitedBy: "user_big_team",
      });
      assert.equal(result.error, undefined);
    }
    const full = await createStoreInvite(db, store.id, {
      email: "one-more@example.com",
      role: "staff",
      invitedBy: "user_big_team",
    });
    assert.deepEqual(full, { error: "team-full" });
  });
});

describe("store members", () => {
  test("lists every store a person belongs to with their role", async () => {
    const memberStores = await listMemberStores(db, "user_staff");
    assert.deepEqual(
      memberStores.map((store) => [store.slug, store.role]),
      [["kickflip", "staff"]],
    );
    const owned = await listMemberStores(db, "user_test");
    assert.deepEqual(
      owned.map((store) => [store.slug, store.role]),
      [
        ["kickflip", "owner"],
        ["rayo", "owner"],
      ],
    );
    const activity = await getMemberStoresActivity(db, "user_staff");
    assert.deepEqual([...activity.keys()], [kickflipId]);
  });

  test("lists the owner, members and open invites on the team page", async () => {
    const team = await listStoreTeam(db, kickflipId);
    assert.equal(team.owner?.userId, "user_test");
    assert.ok(
      team.members.some(
        (member) => member.userId === "user_staff" && member.role === "staff",
      ),
    );
    assert.ok(
      team.invites.some((invite) => invite.email === "intended@example.com"),
    );
    assert.ok(
      !team.invites.some((invite) => invite.email === "staff@example.com"),
    );
  });

  test("tells a deleted owner from one whose details haven't synced", async () => {
    await ensureUser(db, "user_unsynced");
    const [store] = await db
      .insert(stores)
      .values({
        slug: "unsynced-owner",
        name: "Unsynced Owner",
        ownerId: "user_unsynced",
      })
      .returning({ id: stores.id });
    assert.ok(store);

    const unsynced = await listStoreTeam(db, store.id);
    assert.equal(unsynced.owner?.name, null);
    assert.equal(unsynced.owner?.deletedAt, null);

    await deleteClerkUser(db, "user_unsynced");
    const deleted = await listStoreTeam(db, store.id);
    assert.equal(deleted.owner?.name, null);
    assert.ok(deleted.owner?.deletedAt instanceof Date);
  });

  test("changes a member's role and removes them", async () => {
    assert.equal(
      await changeStoreMemberRole(db, kickflipId, "user_staff", "admin"),
      true,
    );
    assert.equal(
      (await getMemberStore(db, "user_staff", "kickflip"))?.role,
      "admin",
    );
    assert.equal(
      await changeStoreMemberRole(db, kickflipId, "user_test", "staff"),
      false,
    );
    assert.equal(
      (await getMemberStore(db, "user_test", "kickflip"))?.role,
      "owner",
    );

    assert.equal(await removeStoreMember(db, kickflipId, "user_staff"), true);
    assert.equal(await getMemberStore(db, "user_staff", "kickflip"), undefined);
  });

  test("cancels the invites a member sent once they lose the team page", async () => {
    await addUser("user_ex_admin", "ex-admin@example.com");
    await addUser("user_alt_admin", "alt-admin@example.com");
    async function inviteFrom(email: string) {
      const result = await createStoreInvite(db, kickflipId, {
        email,
        role: "admin",
        invitedBy: "user_ex_admin",
      });
      assert.ok("token" in result && result.token);
      return result.token;
    }

    const altToken = await invite("ex-admin@example.com", "admin");
    await acceptStoreInvite(db, altToken, {
      userId: "user_ex_admin",
      verifiedEmails: ["ex-admin@example.com"],
    });
    const demotedToken = await inviteFrom("alt-admin@example.com");
    await changeStoreMemberRole(db, kickflipId, "user_ex_admin", "staff");
    assert.equal((await getStoreInvite(db, demotedToken))?.status, "revoked");

    await changeStoreMemberRole(db, kickflipId, "user_ex_admin", "admin");
    const removedToken = await inviteFrom("alt-admin@example.com");
    await removeStoreMember(db, kickflipId, "user_ex_admin");
    assert.equal((await getStoreInvite(db, removedToken))?.status, "revoked");
    assert.deepEqual(
      await acceptStoreInvite(db, removedToken, {
        userId: "user_alt_admin",
        verifiedEmails: ["alt-admin@example.com"],
      }),
      { error: "used" },
    );
  });

  test("ignores an invite whose sender can no longer manage the team", async () => {
    await addUser("user_late_staff", "late-staff@example.com");
    const staffToken = await invite("late-staff@example.com", "staff");
    await acceptStoreInvite(db, staffToken, {
      userId: "user_late_staff",
      verifiedEmails: ["late-staff@example.com"],
    });
    const late = await createStoreInvite(db, kickflipId, {
      email: "late-invite@example.com",
      role: "admin",
      invitedBy: "user_late_staff",
    });
    assert.ok("token" in late && late.token);

    assert.equal((await getStoreInvite(db, late.token))?.status, "revoked");
    const team = await listStoreTeam(db, kickflipId);
    assert.ok(
      !team.invites.some(
        (pending) => pending.email === "late-invite@example.com",
      ),
    );
    assert.deepEqual(
      await acceptStoreInvite(db, late.token, {
        userId: "user_late_invite",
        verifiedEmails: ["late-invite@example.com"],
      }),
      { error: "used" },
    );
    await removeStoreMember(db, kickflipId, "user_late_staff");
  });

  test("keeps a member's role when they accept another invite", async () => {
    await addUser("user_second_email", "first@example.com");
    const staffToken = await invite("first@example.com", "staff");
    await acceptStoreInvite(db, staffToken, {
      userId: "user_second_email",
      verifiedEmails: ["first@example.com"],
    });
    const adminToken = await invite("second@example.com", "admin");
    assert.deepEqual(
      await acceptStoreInvite(db, adminToken, {
        userId: "user_second_email",
        verifiedEmails: ["first@example.com", "second@example.com"],
      }),
      { slug: "kickflip" },
    );
    assert.equal(
      (await getMemberStore(db, "user_second_email", "kickflip"))?.role,
      "staff",
    );
    await removeStoreMember(db, kickflipId, "user_second_email");
  });

  test("removes a deleted user from every store they belong to", async () => {
    await addUser("user_leaving", "leaving@example.com");
    const token = await invite("leaving@example.com", "admin");
    await acceptStoreInvite(db, token, {
      userId: "user_leaving",
      verifiedEmails: ["leaving@example.com"],
    });
    const sent = await createStoreInvite(db, kickflipId, {
      email: "sent-by-leaver@example.com",
      role: "admin",
      invitedBy: "user_leaving",
    });
    assert.ok("token" in sent && sent.token);

    await deleteClerkUser(db, "user_leaving");
    assert.equal(
      await getMemberStore(db, "user_leaving", "kickflip"),
      undefined,
    );
    assert.equal((await getStoreInvite(db, sent.token))?.status, "revoked");
    assert.deepEqual(
      await acceptStoreInvite(db, sent.token, {
        userId: "user_sent_by_leaver",
        verifiedEmails: ["sent-by-leaver@example.com"],
      }),
      { error: "used" },
    );
  });

  test("moves a merged user's memberships to the remaining user", async () => {
    await addUser("user_merged_away", "merged@example.com");
    const token = await invite("merged@example.com", "admin");
    await acceptStoreInvite(db, token, {
      userId: "user_merged_away",
      verifiedEmails: ["merged@example.com"],
    });
    const sent = await createStoreInvite(db, kickflipId, {
      email: "sent-before-merge@example.com",
      role: "staff",
      invitedBy: "user_merged_away",
    });
    assert.ok("token" in sent && sent.token);

    await mergeClerkUsers(db, {
      user: clerkUser("user_merged_into"),
      deleted_user: clerkUser("user_merged_away"),
    });
    assert.equal(
      (await getMemberStore(db, "user_merged_into", "kickflip"))?.role,
      "admin",
    );
    assert.equal((await getStoreInvite(db, sent.token))?.status, "open");
    assert.equal(
      await getMemberStore(db, "user_merged_away", "kickflip"),
      undefined,
    );
  });
});

describe("transferStoreOwnership", () => {
  test("makes a member the owner and keeps the old owner as an admin", async () => {
    await ensureUser(db, "user_transfer_owner");
    const [store] = await db
      .insert(stores)
      .values({
        slug: "handover",
        name: "Handover",
        ownerId: "user_transfer_owner",
      })
      .returning({ id: stores.id });
    assert.ok(store);
    await addUser("user_successor", "successor@example.com");
    const created = await createStoreInvite(db, store.id, {
      email: "successor@example.com",
      role: "admin",
      invitedBy: "user_transfer_owner",
    });
    assert.ok("token" in created && created.token);
    await acceptStoreInvite(db, created.token, {
      userId: "user_successor",
      verifiedEmails: ["successor@example.com"],
    });

    assert.deepEqual(
      await transferStoreOwnership(db, store.id, {
        fromUserId: "user_successor",
        toUserId: "user_transfer_owner",
      }),
      { error: "not-owner" },
    );
    assert.deepEqual(
      await transferStoreOwnership(db, store.id, {
        fromUserId: "user_transfer_owner",
        toUserId: "user_nobody",
      }),
      { error: "not-member" },
    );

    assert.deepEqual(
      await transferStoreOwnership(db, store.id, {
        fromUserId: "user_transfer_owner",
        toUserId: "user_successor",
      }),
      {},
    );
    assert.equal(
      (await getMemberStore(db, "user_successor", "handover"))?.role,
      "owner",
    );
    assert.equal(
      (await getMemberStore(db, "user_transfer_owner", "handover"))?.role,
      "admin",
    );
    const memberRows = await db
      .select({ userId: storeMembers.userId })
      .from(storeMembers)
      .where(eq(storeMembers.storeId, store.id));
    assert.deepEqual(memberRows, [{ userId: "user_transfer_owner" }]);
  });

  test("refuses a member who already owns the most stores allowed", async () => {
    await ensureUser(db, "user_full_owner");
    for (let index = 0; index < maxStoresPerOwner; index += 1) {
      await db.insert(stores).values({
        slug: `full-owner-${index}`,
        name: `Full ${index}`,
        ownerId: "user_full_owner",
      });
    }
    await db.insert(storeMembers).values({
      storeId: kickflipId,
      userId: "user_full_owner",
      role: "admin",
    });
    assert.deepEqual(
      await transferStoreOwnership(db, kickflipId, {
        fromUserId: "user_test",
        toUserId: "user_full_owner",
      }),
      { error: "store-limit" },
    );
    assert.equal(
      (await getMemberStore(db, "user_test", "kickflip"))?.role,
      "owner",
    );
  });
});
