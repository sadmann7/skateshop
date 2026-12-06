import { and, asc, count, eq, isNull } from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  type NewStore,
  orders,
  products,
  stores,
  users,
} from "./schema/index.ts";
import { ensureUser } from "./users.ts";

const ownerStoreColumns = {
  id: stores.id,
  slug: stores.slug,
  name: stores.name,
  description: stores.description,
  country: stores.country,
  currency: stores.currency,
  defaultLocale: stores.defaultLocale,
  locales: stores.locales,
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

/** Counts products, published products and paid orders for a store's dashboard navigation and setup state. */
export async function getStoreSidebarCounts(db: Database, storeId: string) {
  const [[productRow], [activeProductRow], [paidOrderRow]] = await Promise.all([
    db
      .select({ count: count() })
      .from(products)
      .where(eq(products.storeId, storeId)),
    db
      .select({ count: count() })
      .from(products)
      .where(and(eq(products.storeId, storeId), eq(products.status, "active"))),
    db
      .select({ count: count() })
      .from(orders)
      .where(and(eq(orders.storeId, storeId), eq(orders.status, "paid"))),
  ]);

  return {
    productCount: productRow?.count ?? 0,
    activeProductCount: activeProductRow?.count ?? 0,
    paidOrderCount: paidOrderRow?.count ?? 0,
  };
}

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

/** The most stores one account can own. */
export const maxStoresPerOwner = 3;

/** Counts the stores a user owns. */
export async function countOwnerStores(db: Database, ownerId: string) {
  const [row] = await db
    .select({ count: count() })
    .from(stores)
    .where(eq(stores.ownerId, ownerId));
  return row?.count ?? 0;
}

export type CreateStoreResult =
  | { slug: string; error?: undefined }
  | { slug?: undefined; error: "slug-taken" | "store-limit" };

/** Creates a store for its owner, unless the slug is taken or the owner already has the most stores allowed. */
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
): Promise<CreateStoreResult> {
  return db.transaction(async (tx) => {
    await ensureUser(tx, store.ownerId);
    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, store.ownerId))
      .for("update");
    if ((await countOwnerStores(tx, store.ownerId)) >= maxStoresPerOwner) {
      return { error: "store-limit" };
    }

    const [created] = await tx
      .insert(stores)
      .values(store)
      .onConflictDoNothing({ target: stores.slug })
      .returning({ slug: stores.slug });
    return created ? { slug: created.slug } : { error: "slug-taken" };
  });
}
