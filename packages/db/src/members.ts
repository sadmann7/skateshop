import { and, asc, count, eq, gt, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { createHash, randomBytes } from "node:crypto";

import type { Database } from "./index.ts";
import type { InvitableStoreRole } from "./store-roles.ts";

import { countOwnerStores, maxStoresPerOwner } from "./dashboard.ts";
import { storeInvites, storeMembers, stores, users } from "./schema/index.ts";
import { canStoreRole, invitableStoreRoles } from "./store-roles.ts";
import { ensureUser, userDisplayName } from "./users.ts";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** How long an invite link works. */
export const storeInviteLifetimeMs = 7 * 24 * 60 * 60 * 1000;

/** The most members and open invites a store can have, besides its owner. */
export const maxStoreTeamSize = 25;

/** Hashes an invite token for lookup; tokens are random, so a fast hash is enough. */
export function hashInviteToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function normalizeInviteEmail(email: string) {
  return email.trim().toLowerCase();
}

const teamManagerRoles = invitableStoreRoles.filter((role) =>
  canStoreRole(role, "team"),
);

const isInviterTeamManager = sql<boolean>`(
  exists (
    select 1 from ${stores} invite_store
    where invite_store.id = ${storeInvites.storeId}
      and invite_store.owner_id = ${storeInvites.invitedBy}
  )
  or exists (
    select 1 from ${storeMembers} invite_member
    where invite_member.store_id = ${storeInvites.storeId}
      and invite_member.user_id = ${storeInvites.invitedBy}
      and invite_member.role in (${sql.join(
        teamManagerRoles.map((role) => sql`${role}`),
        sql`, `,
      )})
  )
)`;

/** Lists a store's owner, members and invites that are still open, for its team page. */
export async function listStoreTeam(
  db: Database,
  storeId: string,
  options: { now?: Date } = {},
) {
  const now = options.now ?? new Date();
  const inviter = alias(users, "inviter");

  const [[owner], members, invites] = await Promise.all([
    db
      .select({
        userId: users.id,
        name: userDisplayName,
        email: users.email,
        imageUrl: users.imageUrl,
        deletedAt: users.deletedAt,
      })
      .from(stores)
      .innerJoin(users, eq(users.id, stores.ownerId))
      .where(eq(stores.id, storeId)),
    db
      .select({
        userId: storeMembers.userId,
        role: storeMembers.role,
        name: userDisplayName,
        email: users.email,
        imageUrl: users.imageUrl,
        deletedAt: users.deletedAt,
        joinedAt: storeMembers.createdAt,
      })
      .from(storeMembers)
      .innerJoin(users, eq(users.id, storeMembers.userId))
      .where(eq(storeMembers.storeId, storeId))
      .orderBy(asc(storeMembers.createdAt)),
    db
      .select({
        id: storeInvites.id,
        email: storeInvites.email,
        role: storeInvites.role,
        invitedByName: sql<
          string | null
        >`case when ${inviter.deletedAt} is null then coalesce(${inviter.name}, ${inviter.email}) end`,
        expiresAt: storeInvites.expiresAt,
        createdAt: storeInvites.createdAt,
      })
      .from(storeInvites)
      .leftJoin(inviter, eq(inviter.id, storeInvites.invitedBy))
      .where(
        and(
          eq(storeInvites.storeId, storeId),
          isNull(storeInvites.acceptedAt),
          isNull(storeInvites.revokedAt),
          isInviterTeamManager,
        ),
      )
      .orderBy(asc(storeInvites.createdAt)),
  ]);

  return {
    owner: owner ?? null,
    members,
    invites: invites.map((invite) => ({
      ...invite,
      isExpired: invite.expiresAt <= now,
    })),
  };
}

export type StoreTeam = Awaited<ReturnType<typeof listStoreTeam>>;

export type CreateStoreInviteResult =
  | { token: string; inviteId: string; expiresAt: Date; error?: undefined }
  | { error: "member" | "team-full" | "not-found" };

/** Invites an email to a store with a role, replacing any open invite for the same email, and returns the token to send. */
export async function createStoreInvite(
  db: Database,
  storeId: string,
  input: {
    email: string;
    role: InvitableStoreRole;
    invitedBy: string;
    now?: Date;
  },
): Promise<CreateStoreInviteResult> {
  const email = normalizeInviteEmail(input.email);
  const now = input.now ?? new Date();

  return db.transaction(async (tx) => {
    const [store] = await tx
      .select({ id: stores.id })
      .from(stores)
      .where(and(eq(stores.id, storeId), isNull(stores.archivedAt)))
      .for("update");
    if (!store) return { error: "not-found" };

    const [existingMember] = await tx
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          sql`lower(${users.email}) = ${email}`,
          isNull(users.deletedAt),
          sql`(${users.id} in (select ${stores.ownerId} from ${stores} where ${stores.id} = ${storeId})
            or ${users.id} in (select ${storeMembers.userId} from ${storeMembers} where ${storeMembers.storeId} = ${storeId}))`,
        ),
      )
      .limit(1);
    if (existingMember) return { error: "member" };

    await tx
      .update(storeInvites)
      .set({ revokedAt: now })
      .where(
        and(
          eq(storeInvites.storeId, storeId),
          eq(storeInvites.email, email),
          isNull(storeInvites.acceptedAt),
          isNull(storeInvites.revokedAt),
        ),
      );

    const [[memberRow], [inviteRow]] = await Promise.all([
      tx
        .select({ count: count() })
        .from(storeMembers)
        .where(eq(storeMembers.storeId, storeId)),
      tx
        .select({ count: count() })
        .from(storeInvites)
        .where(
          and(
            eq(storeInvites.storeId, storeId),
            isNull(storeInvites.acceptedAt),
            isNull(storeInvites.revokedAt),
            gt(storeInvites.expiresAt, now),
            isInviterTeamManager,
          ),
        ),
    ]);
    if ((memberRow?.count ?? 0) + (inviteRow?.count ?? 0) >= maxStoreTeamSize) {
      return { error: "team-full" };
    }

    await ensureUser(tx, input.invitedBy);
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(now.getTime() + storeInviteLifetimeMs);
    const [invite] = await tx
      .insert(storeInvites)
      .values({
        storeId,
        email,
        role: input.role,
        tokenHash: hashInviteToken(token),
        invitedBy: input.invitedBy,
        expiresAt,
        createdAt: now,
      })
      .returning({ id: storeInvites.id });
    if (!invite) throw new Error("The invite wasn't saved.");
    return { token, inviteId: invite.id, expiresAt };
  });
}

export type StoreInviteStatus = "open" | "expired" | "accepted" | "revoked";

/** Reads the invite a token belongs to, for the page that accepts it. */
export async function getStoreInvite(
  db: Database,
  token: string,
  options: { now?: Date } = {},
) {
  const now = options.now ?? new Date();
  const [invite] = await db
    .select({
      id: storeInvites.id,
      email: storeInvites.email,
      role: storeInvites.role,
      expiresAt: storeInvites.expiresAt,
      acceptedAt: storeInvites.acceptedAt,
      revokedAt: storeInvites.revokedAt,
      storeName: stores.name,
      storeSlug: stores.slug,
      invitedByName: userDisplayName,
      isInviterTeamManager,
    })
    .from(storeInvites)
    .innerJoin(
      stores,
      and(eq(stores.id, storeInvites.storeId), isNull(stores.archivedAt)),
    )
    .leftJoin(users, eq(users.id, storeInvites.invitedBy))
    .where(eq(storeInvites.tokenHash, hashInviteToken(token)));
  if (!invite) return null;

  const status: StoreInviteStatus = invite.acceptedAt
    ? "accepted"
    : invite.revokedAt || !invite.isInviterTeamManager
      ? "revoked"
      : invite.expiresAt <= now
        ? "expired"
        : "open";
  return {
    email: invite.email,
    role: invite.role,
    storeName: invite.storeName,
    storeSlug: invite.storeSlug,
    invitedByName: invite.invitedByName,
    expiresAt: invite.expiresAt,
    status,
  };
}

export type AcceptStoreInviteResult =
  | { slug: string; error?: undefined }
  | {
      error: "not-found" | "expired" | "used" | "email-mismatch" | "owner";
    };

/** Adds the signed-in user to the invite's store with its role, once, when one of their verified emails is the one invited. */
export async function acceptStoreInvite(
  db: Database,
  token: string,
  input: { userId: string; verifiedEmails: string[]; now?: Date },
): Promise<AcceptStoreInviteResult> {
  const now = input.now ?? new Date();
  const emails = new Set(input.verifiedEmails.map(normalizeInviteEmail));

  return db.transaction(async (tx) => {
    const [invite] = await tx
      .select({
        id: storeInvites.id,
        storeId: storeInvites.storeId,
        email: storeInvites.email,
        role: storeInvites.role,
        invitedBy: storeInvites.invitedBy,
        expiresAt: storeInvites.expiresAt,
        acceptedAt: storeInvites.acceptedAt,
        revokedAt: storeInvites.revokedAt,
      })
      .from(storeInvites)
      .where(eq(storeInvites.tokenHash, hashInviteToken(token)))
      .for("update");
    if (!invite) return { error: "not-found" };

    const [store] = await tx
      .select({
        slug: stores.slug,
        ownerId: stores.ownerId,
        isInviterTeamManager,
      })
      .from(stores)
      .innerJoin(storeInvites, eq(storeInvites.id, invite.id))
      .where(and(eq(stores.id, invite.storeId), isNull(stores.archivedAt)));
    if (!store) return { error: "not-found" };
    if (invite.acceptedAt || invite.revokedAt || !store.isInviterTeamManager) {
      return { error: "used" };
    }
    if (invite.expiresAt <= now) return { error: "expired" };
    if (!emails.has(invite.email)) return { error: "email-mismatch" };
    if (store.ownerId === input.userId) return { error: "owner" };

    await ensureUser(tx, input.userId);
    await tx
      .insert(storeMembers)
      .values({
        storeId: invite.storeId,
        userId: input.userId,
        role: invite.role,
        invitedBy: invite.invitedBy,
      })
      .onConflictDoNothing();
    await tx
      .update(storeInvites)
      .set({ acceptedAt: now, acceptedBy: input.userId })
      .where(eq(storeInvites.id, invite.id));
    return { slug: store.slug };
  });
}

/** Cancels a store's open invite, or returns false when it has no such invite. */
export async function revokeStoreInvite(
  db: Database,
  storeId: string,
  inviteId: string,
) {
  const [revoked] = await db
    .update(storeInvites)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(storeInvites.id, inviteId),
        eq(storeInvites.storeId, storeId),
        isNull(storeInvites.acceptedAt),
        isNull(storeInvites.revokedAt),
      ),
    )
    .returning({ id: storeInvites.id });
  return Boolean(revoked);
}

async function revokeInvitesSentBy(
  tx: Transaction,
  storeId: string,
  userId: string,
) {
  await tx
    .update(storeInvites)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(storeInvites.storeId, storeId),
        eq(storeInvites.invitedBy, userId),
        isNull(storeInvites.acceptedAt),
        isNull(storeInvites.revokedAt),
      ),
    );
}

/** Gives a store's member another role, or returns false when they aren't a member. */
export async function changeStoreMemberRole(
  db: Database,
  storeId: string,
  userId: string,
  role: InvitableStoreRole,
) {
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(storeMembers)
      .set({ role })
      .where(
        and(eq(storeMembers.storeId, storeId), eq(storeMembers.userId, userId)),
      )
      .returning({ userId: storeMembers.userId });
    if (updated && !canStoreRole(role, "team")) {
      await revokeInvitesSentBy(tx, storeId, userId);
    }
    return Boolean(updated);
  });
}

/** Removes a member from a store, or returns false when they aren't one. */
export async function removeStoreMember(
  db: Database,
  storeId: string,
  userId: string,
) {
  return db.transaction(async (tx) => {
    const [removed] = await tx
      .delete(storeMembers)
      .where(
        and(eq(storeMembers.storeId, storeId), eq(storeMembers.userId, userId)),
      )
      .returning({ userId: storeMembers.userId });
    if (removed) await revokeInvitesSentBy(tx, storeId, userId);
    return Boolean(removed);
  });
}

export type TransferStoreOwnershipResult =
  | { error?: undefined }
  | { error: "not-owner" | "not-member" | "store-limit" };

/** Makes a member the store's owner and keeps the previous owner on as an admin. */
export async function transferStoreOwnership(
  db: Database,
  storeId: string,
  input: { fromUserId: string; toUserId: string },
): Promise<TransferStoreOwnershipResult> {
  return db.transaction(async (tx) => {
    const [store] = await tx
      .select({ id: stores.id })
      .from(stores)
      .where(
        and(
          eq(stores.id, storeId),
          eq(stores.ownerId, input.fromUserId),
          isNull(stores.archivedAt),
        ),
      )
      .for("update");
    if (!store) return { error: "not-owner" };

    const [member] = await tx
      .select({ userId: storeMembers.userId })
      .from(storeMembers)
      .where(
        and(
          eq(storeMembers.storeId, storeId),
          eq(storeMembers.userId, input.toUserId),
        ),
      )
      .for("update");
    if (!member) return { error: "not-member" };

    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, input.toUserId))
      .for("update");
    if ((await countOwnerStores(tx, input.toUserId)) >= maxStoresPerOwner) {
      return { error: "store-limit" };
    }

    await tx
      .delete(storeMembers)
      .where(
        and(
          eq(storeMembers.storeId, storeId),
          eq(storeMembers.userId, input.toUserId),
        ),
      );
    await tx
      .update(stores)
      .set({ ownerId: input.toUserId })
      .where(eq(stores.id, storeId));
    await tx.insert(storeMembers).values({
      storeId,
      userId: input.fromUserId,
      role: "admin",
      invitedBy: input.toUserId,
    });
    return {};
  });
}
