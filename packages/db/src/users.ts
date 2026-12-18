import { and, eq, isNull, lte, or, sql } from "drizzle-orm";

import type { Database } from "./index.ts";

import { storeInvites, storeMembers, stores, users } from "./schema/index.ts";

/** A joined user's name, or their email when they have none, or null once they're deleted. */
export const userDisplayName = sql<
  string | null
>`case when ${users.deletedAt} is null then coalesce(${users.name}, ${users.email}) end`;

/** The fields of a Clerk user JSON object that the database keeps. */
export interface ClerkUserJson {
  id: string;
  first_name: string | null;
  last_name: string | null;
  image_url: string;
  primary_email_address_id: string | null;
  email_addresses: { id: string; email_address: string }[];
  updated_at: number;
}

function toUserRow(user: ClerkUserJson) {
  const email = user.email_addresses.find(
    (address) => address.id === user.primary_email_address_id,
  );
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ");

  return {
    id: user.id,
    email: email?.email_address ?? null,
    name: name || null,
    imageUrl: user.image_url || null,
    clerkUpdatedAt: new Date(user.updated_at),
  };
}

/** Saves a Clerk user, ignoring it when the stored copy is newer or the user was deleted. */
export async function upsertClerkUser(db: Database, user: ClerkUserJson) {
  const row = toUserRow(user);

  await db
    .insert(users)
    .values(row)
    .onConflictDoUpdate({
      target: users.id,
      set: {
        email: row.email,
        name: row.name,
        imageUrl: row.imageUrl,
        clerkUpdatedAt: row.clerkUpdatedAt,
        updatedAt: sql`now()`,
      },
      setWhere: and(
        isNull(users.deletedAt),
        or(
          isNull(users.clerkUpdatedAt),
          lte(users.clerkUpdatedAt, row.clerkUpdatedAt),
        ),
      ),
    });
}

/** Marks a Clerk user deleted, clears their personal details and removes them from the stores they belong to, keeping the row for the stores and orders that point to it. */
export async function deleteClerkUser(db: Database, id: string) {
  await db.delete(storeMembers).where(eq(storeMembers.userId, id));
  await db
    .update(storeInvites)
    .set({ revokedAt: sql`now()` })
    .where(
      and(
        eq(storeInvites.invitedBy, id),
        isNull(storeInvites.acceptedAt),
        isNull(storeInvites.revokedAt),
      ),
    );
  await db
    .insert(users)
    .values({ id, deletedAt: sql`now()` })
    .onConflictDoUpdate({
      target: users.id,
      set: {
        email: null,
        name: null,
        imageUrl: null,
        deletedAt: sql`now()`,
        updatedAt: sql`now()`,
      },
      setWhere: isNull(users.deletedAt),
    });
}

/** Applies a Clerk user merge: the remaining user takes over the merged user's stores and memberships, and the merged user is deleted. */
export async function mergeClerkUsers(
  db: Database,
  merge: { user: ClerkUserJson; deleted_user: ClerkUserJson },
) {
  await db.transaction(async (tx) => {
    await upsertClerkUser(tx, merge.user);
    await tx
      .update(stores)
      .set({ ownerId: merge.user.id })
      .where(eq(stores.ownerId, merge.deleted_user.id));
    await tx.execute(sql`
      insert into ${storeMembers} (store_id, user_id, role, invited_by)
      select m.store_id, ${merge.user.id}, m.role, m.invited_by
      from ${storeMembers} m
      join ${stores} s on s.id = m.store_id
      where m.user_id = ${merge.deleted_user.id} and s.owner_id <> ${merge.user.id}
      on conflict (store_id, user_id) do nothing`);
    await tx
      .delete(storeMembers)
      .where(
        and(
          eq(storeMembers.userId, merge.user.id),
          sql`${storeMembers.storeId} in (select ${stores.id} from ${stores} where ${stores.ownerId} = ${merge.user.id})`,
        ),
      );
    await tx
      .update(storeInvites)
      .set({ invitedBy: merge.user.id })
      .where(eq(storeInvites.invitedBy, merge.deleted_user.id));
    await deleteClerkUser(tx, merge.deleted_user.id);
  });
}

/** Creates a placeholder row for a user ID that Clerk hasn't sent yet. */
export async function ensureUser(db: Database, id: string) {
  await db.insert(users).values({ id }).onConflictDoNothing();
}

/** Reads the email kept for a user, if any. */
export async function getUserEmail(db: Database, id: string) {
  const [user] = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, id));
  return user?.email ?? null;
}
