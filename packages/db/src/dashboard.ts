import { and, asc, eq, isNull } from "drizzle-orm";

import type { Database } from "./index.ts";

import { type NewStore, stores } from "./schema/index.ts";
import { ensureUser } from "./users.ts";

const ownerStoreColumns = {
  id: stores.id,
  slug: stores.slug,
  name: stores.name,
  country: stores.country,
  currency: stores.currency,
  stripeAccountId: stores.stripeAccountId,
  canAcceptPayments: stores.canAcceptPayments,
};

/** Lists the stores a user owns. */
export async function listOwnerStores(db: Database, ownerId: string) {
  return db
    .select(ownerStoreColumns)
    .from(stores)
    .where(eq(stores.ownerId, ownerId))
    .orderBy(asc(stores.name));
}

/** Loads one store by its slug, only when the user owns it. */
export async function getOwnerStore(
  db: Database,
  ownerId: string,
  slug: string,
) {
  const [store] = await db
    .select(ownerStoreColumns)
    .from(stores)
    .where(and(eq(stores.ownerId, ownerId), eq(stores.slug, slug)));
  return store;
}

export type OwnerStore = NonNullable<Awaited<ReturnType<typeof getOwnerStore>>>;

/** Links a Stripe account to a store that has none, or in place of the closed account it names, and returns the account the store ends up with. */
export async function claimStripeAccount(
  db: Database,
  storeId: string,
  stripeAccountId: string,
  closedAccountId: string | null = null,
) {
  await db
    .update(stores)
    .set({ stripeAccountId, canAcceptPayments: false })
    .where(
      and(
        eq(stores.id, storeId),
        closedAccountId
          ? eq(stores.stripeAccountId, closedAccountId)
          : isNull(stores.stripeAccountId),
      ),
    );

  const [store] = await db
    .select({ stripeAccountId: stores.stripeAccountId })
    .from(stores)
    .where(eq(stores.id, storeId));
  return store?.stripeAccountId ?? null;
}

/** Records whether the store linked to a Stripe account can take payments. */
export async function setCanAcceptPayments(
  db: Database,
  stripeAccountId: string,
  canAcceptPayments: boolean,
) {
  await db
    .update(stores)
    .set({ canAcceptPayments })
    .where(eq(stores.stripeAccountId, stripeAccountId));
}

/** Creates a store for its owner and returns its slug, or null when another store has the slug. */
export async function createStore(
  db: Database,
  store: Pick<
    NewStore,
    | "ownerId"
    | "name"
    | "slug"
    | "country"
    | "currency"
    | "locales"
    | "defaultLocale"
  >,
) {
  return db.transaction(async (tx) => {
    await ensureUser(tx, store.ownerId);
    const [created] = await tx
      .insert(stores)
      .values(store)
      .onConflictDoNothing({ target: stores.slug })
      .returning({ slug: stores.slug });
    return created?.slug ?? null;
  });
}
