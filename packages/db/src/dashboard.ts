import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  sql,
} from "drizzle-orm";

import type { Database } from "./index.ts";
import type { StoreEmailAlerts } from "./store-alerts.ts";

import { storeVerifiedDomain } from "./domains.ts";
import { addStarterPolicyPages, type StarterPolicyDraft } from "./policies.ts";
import { getSalesWindow, soldOrderStatuses } from "./sales-window.ts";
import { netSalesSum, orderDate, orderDateBucket } from "./sales.ts";
import {
  collections,
  type NewStore,
  orders,
  products,
  productTranslations,
  shippingRates,
  shippingRateTranslations,
  type Store,
  storeDomains,
  stores,
  storeSections,
  users,
  variants,
  variantTranslations,
} from "./schema/index.ts";
import { ensureUser } from "./users.ts";

const ownerStoreColumns = {
  id: stores.id,
  ownerId: stores.ownerId,
  slug: stores.slug,
  name: stores.name,
  description: stores.description,
  country: stores.country,
  currency: stores.currency,
  defaultLocale: stores.defaultLocale,
  locales: stores.locales,
  stripeAccountId: stores.stripeAccountId,
  canAcceptPayments: stores.canAcceptPayments,
  isTaxEnabled: stores.isTaxEnabled,
  taxCode: stores.taxCode,
  hasAbandonedCartReminders: stores.hasAbandonedCartReminders,
  lowStockThreshold: stores.lowStockThreshold,
  logo: stores.logo,
  logoKey: stores.logoKey,
  accentColor: stores.accentColor,
  style: stores.style,
  colorMode: stores.colorMode,
  accentStrength: stores.accentStrength,
  cartBehavior: stores.cartBehavior,
  headingFont: stores.headingFont,
  bodyFont: stores.bodyFont,
  coverImage: stores.coverImage,
  coverImageKey: stores.coverImageKey,
  coverHeadline: stores.coverHeadline,
  coverTagline: stores.coverTagline,
  verifiedDomain: storeVerifiedDomain,
};

/** Lists the active stores a user owns. */
export async function listOwnerStores(db: Database, ownerId: string) {
  return db
    .select(ownerStoreColumns)
    .from(stores)
    .where(and(eq(stores.ownerId, ownerId), isNull(stores.archivedAt)))
    .orderBy(asc(stores.name));
}

/** Loads 30-day daily net sales, the paid orders waiting to ship and the live products for every active store a user owns, in one pass. */
export async function getOwnerStoresActivity(
  db: Database,
  ownerId: string,
  options: { now?: Date } = {},
) {
  const salesWindow = getSalesWindow("30d", options.now ?? new Date());
  const dayExpr = orderDateBucket(salesWindow);
  const ownedStore = and(
    eq(stores.id, orders.storeId),
    eq(stores.ownerId, ownerId),
    isNull(stores.archivedAt),
  );

  const [salesRows, toShipRows, liveProductRows] = await Promise.all([
    db
      .select({
        storeId: orders.storeId,
        day: dayExpr,
        net: netSalesSum,
      })
      .from(orders)
      .innerJoin(stores, ownedStore)
      .where(
        and(
          inArray(orders.status, [...soldOrderStatuses]),
          gte(orderDate, salesWindow.start),
          lt(orderDate, salesWindow.end),
        ),
      )
      .groupBy(orders.storeId, dayExpr),
    db
      .select({ storeId: orders.storeId, count: count() })
      .from(orders)
      .innerJoin(stores, ownedStore)
      .where(eq(orders.status, "paid"))
      .groupBy(orders.storeId),
    db
      .select({ storeId: products.storeId, count: count() })
      .from(products)
      .innerJoin(
        stores,
        and(
          eq(stores.id, products.storeId),
          eq(stores.ownerId, ownerId),
          isNull(stores.archivedAt),
        ),
      )
      .where(eq(products.status, "active"))
      .groupBy(products.storeId),
  ]);

  const salesByStoreDay = new Map(
    salesRows.map((row) => [`${row.storeId}:${row.day}`, row.net]),
  );
  const storeIds = new Set([
    ...salesRows.map((row) => row.storeId),
    ...toShipRows.map((row) => row.storeId),
    ...liveProductRows.map((row) => row.storeId),
  ]);
  const toShipByStore = new Map(
    toShipRows.map((row) => [row.storeId, row.count]),
  );
  const liveProductsByStore = new Map(
    liveProductRows.map((row) => [row.storeId, row.count]),
  );

  return new Map(
    [...storeIds].map((storeId) => {
      const daily = salesWindow.buckets.map(
        (bucket) => salesByStoreDay.get(`${storeId}:${bucket.key}`) ?? 0,
      );
      return [
        storeId,
        {
          sales: daily.reduce((sum, value) => sum + value, 0),
          daily,
          toShip: toShipByStore.get(storeId) ?? 0,
          liveProducts: liveProductsByStore.get(storeId) ?? 0,
        },
      ];
    }),
  );
}

/** Loads one active store by its slug, only when the user owns it. */
export async function getOwnerStore(
  db: Database,
  ownerId: string,
  slug: string,
) {
  const [store] = await db
    .select(ownerStoreColumns)
    .from(stores)
    .where(
      and(
        eq(stores.ownerId, ownerId),
        eq(stores.slug, slug),
        isNull(stores.archivedAt),
      ),
    );
  return store;
}

export type OwnerStore = NonNullable<Awaited<ReturnType<typeof getOwnerStore>>>;

/** Counts products, published products and paid orders for a store's dashboard navigation and setup state. */
export async function getStoreSidebarCounts(db: Database, storeId: string) {
  const [[productRow], [activeProductRow], [collectionRow], [paidOrderRow]] =
    await Promise.all([
      db
        .select({ count: count() })
        .from(products)
        .where(eq(products.storeId, storeId)),
      db
        .select({ count: count() })
        .from(products)
        .where(
          and(eq(products.storeId, storeId), eq(products.status, "active")),
        ),
      db
        .select({ count: count() })
        .from(collections)
        .where(eq(collections.storeId, storeId)),
      db
        .select({ count: count() })
        .from(orders)
        .where(and(eq(orders.storeId, storeId), eq(orders.status, "paid"))),
    ]);

  return {
    productCount: productRow?.count ?? 0,
    activeProductCount: activeProductRow?.count ?? 0,
    collectionCount: collectionRow?.count ?? 0,
    paidOrderCount: paidOrderRow?.count ?? 0,
  };
}

/** Links a Stripe account to an active store that has none, or in place of the closed account it names, while the store keeps the region the account was created for, and returns the account the store ends up with. */
export async function claimStripeAccount(
  db: Database,
  store: { id: string; country: string; currency: string },
  stripeAccountId: string,
  closedAccountId: string | null = null,
) {
  await db
    .update(stores)
    .set({ stripeAccountId, canAcceptPayments: false })
    .where(
      and(
        eq(stores.id, store.id),
        eq(stores.country, store.country),
        eq(stores.currency, store.currency),
        isNull(stores.archivedAt),
        closedAccountId
          ? eq(stores.stripeAccountId, closedAccountId)
          : isNull(stores.stripeAccountId),
      ),
    );

  const [linked] = await db
    .select({ stripeAccountId: stores.stripeAccountId })
    .from(stores)
    .where(and(eq(stores.id, store.id), isNull(stores.archivedAt)));
  return linked?.stripeAccountId ?? null;
}

/** Records whether the store linked to a Stripe account can take payments, and returns that store. */
export async function setCanAcceptPayments(
  db: Database,
  stripeAccountId: string,
  canAcceptPayments: boolean,
) {
  return db
    .update(stores)
    .set({ canAcceptPayments })
    .where(eq(stores.stripeAccountId, stripeAccountId))
    .returning({ id: stores.id });
}

/** The most stores one account can own. */
export const maxStoresPerOwner = 3;

/** Counts the active stores a user owns. */
export async function countOwnerStores(db: Database, ownerId: string) {
  const [row] = await db
    .select({ count: count() })
    .from(stores)
    .where(and(eq(stores.ownerId, ownerId), isNull(stores.archivedAt)));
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
  policyDrafts: StarterPolicyDraft[] = [],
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
      .returning({ id: stores.id, slug: stores.slug });
    if (!created) return { error: "slug-taken" };

    await tx.insert(storeSections).values([
      {
        storeId: created.id,
        kind: "cover",
        position: 0,
        settings: { background: "accent", imageUrl: null, imageKey: null },
      },
      {
        storeId: created.id,
        kind: "product_grid",
        position: 1,
        settings: {},
      },
    ]);
    await addStarterPolicyPages(
      tx,
      created.id,
      store.defaultLocale ?? "en",
      policyDrafts,
    );
    return { slug: created.slug };
  });
}

export interface StoreAppearanceInput {
  coverHeadline: Record<string, string> | null;
  coverTagline: Record<string, string> | null;
}

/** Updates a store's localized cover text. */
export async function updateStoreAppearance(
  db: Database,
  storeId: string,
  appearance: StoreAppearanceInput,
) {
  const [updated] = await db
    .update(stores)
    .set({
      coverHeadline: appearance.coverHeadline,
      coverTagline: appearance.coverTagline,
    })
    .where(and(eq(stores.id, storeId), isNull(stores.archivedAt)))
    .returning({ id: stores.id });
  return Boolean(updated);
}

export type StoreStyleInput = Pick<
  NewStore,
  | "accentColor"
  | "style"
  | "colorMode"
  | "accentStrength"
  | "headingFont"
  | "bodyFont"
>;

/** Updates a store's style, accent and color mode; a null override follows the style. */
export async function updateStoreStyle(
  db: Database,
  storeId: string,
  input: Required<StoreStyleInput>,
) {
  const [updated] = await db
    .update(stores)
    .set({
      accentColor: input.accentColor,
      style: input.style,
      colorMode: input.colorMode,
      accentStrength: input.accentStrength,
      headingFont: input.headingFont,
      bodyFont: input.bodyFont,
    })
    .where(and(eq(stores.id, storeId), isNull(stores.archivedAt)))
    .returning({ id: stores.id });
  return Boolean(updated);
}

/** Sets whether adding to cart opens the cart sheet or only updates the count. */
export async function updateStoreCartBehavior(
  db: Database,
  storeId: string,
  cartBehavior: Store["cartBehavior"],
) {
  const [updated] = await db
    .update(stores)
    .set({ cartBehavior })
    .where(and(eq(stores.id, storeId), isNull(stores.archivedAt)))
    .returning({ id: stores.id });
  return Boolean(updated);
}

/** Replaces a store's logo and returns the previous Uploadthing file key, if any. */
export async function setStoreLogo(
  db: Database,
  storeId: string,
  image: { key: string; url: string },
) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ logoKey: stores.logoKey })
      .from(stores)
      .where(and(eq(stores.id, storeId), isNull(stores.archivedAt)))
      .for("update");
    if (!existing) return null;

    await tx
      .update(stores)
      .set({ logo: image.url, logoKey: image.key })
      .where(and(eq(stores.id, storeId), isNull(stores.archivedAt)));
    return { previousKey: existing.logoKey };
  });
}

/** Clears a store's logo and returns the removed Uploadthing file key, if any. */
export async function removeStoreLogo(db: Database, storeId: string) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ logoKey: stores.logoKey })
      .from(stores)
      .where(and(eq(stores.id, storeId), isNull(stores.archivedAt)))
      .for("update");
    if (!existing) return null;

    await tx
      .update(stores)
      .set({ logo: null, logoKey: null })
      .where(and(eq(stores.id, storeId), isNull(stores.archivedAt)));
    return existing.logoKey;
  });
}

/** Replaces a store's cover image and returns the previous Uploadthing file key, if any. */
export async function setStoreCoverImage(
  db: Database,
  storeId: string,
  image: { key: string; url: string },
) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ coverImageKey: stores.coverImageKey })
      .from(stores)
      .where(and(eq(stores.id, storeId), isNull(stores.archivedAt)))
      .for("update");
    if (!existing) return null;

    await tx
      .update(stores)
      .set({ coverImage: image.url, coverImageKey: image.key })
      .where(and(eq(stores.id, storeId), isNull(stores.archivedAt)));
    return { previousKey: existing.coverImageKey };
  });
}

/** Clears a store's cover image and returns the removed Uploadthing file key, if any. */
export async function removeStoreCoverImage(db: Database, storeId: string) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ coverImageKey: stores.coverImageKey })
      .from(stores)
      .where(and(eq(stores.id, storeId), isNull(stores.archivedAt)))
      .for("update");
    if (!existing) return null;

    await tx
      .update(stores)
      .set({ coverImage: null, coverImageKey: null })
      .where(and(eq(stores.id, storeId), isNull(stores.archivedAt)));
    return existing.coverImageKey;
  });
}

export interface StoreSettingsInput {
  name: string;
  description: string | null;
  locales: string[];
  defaultLocale: string;
  country?: string;
  currency?: string;
  tax?: { isTaxEnabled: boolean; taxCode: string };
  emailAlerts?: StoreEmailAlerts;
}

export type UpdateStoreSettingsResult =
  | { store: OwnerStore; error?: undefined }
  | { store?: undefined; error: "not-found" | "region-locked" };

/** Updates a store's details, tax and email alerts in one transaction, refusing country or currency changes once a Stripe account is connected. */
export async function updateStoreSettings(
  db: Database,
  storeId: string,
  ownerId: string,
  input: StoreSettingsInput,
): Promise<UpdateStoreSettingsResult> {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: stores.id,
        country: stores.country,
        currency: stores.currency,
        stripeAccountId: stores.stripeAccountId,
        defaultLocale: stores.defaultLocale,
      })
      .from(stores)
      .where(
        and(
          eq(stores.id, storeId),
          eq(stores.ownerId, ownerId),
          isNull(stores.archivedAt),
        ),
      )
      .for("update");
    if (!existing) return { error: "not-found" };

    const isRegionChangeRequested =
      (input.country !== undefined && input.country !== existing.country) ||
      (input.currency !== undefined && input.currency !== existing.currency);
    if (existing.stripeAccountId !== null && isRegionChangeRequested) {
      return { error: "region-locked" };
    }

    // variants.name and shipping_rates.name hold the default locale, so their other names swap with it.
    if (input.defaultLocale !== existing.defaultLocale) {
      await tx.execute(sql`
        insert into ${shippingRateTranslations} (rate_id, store_id, locale, name)
        select id, store_id, ${existing.defaultLocale}, name from ${shippingRates}
        where store_id = ${storeId}
        on conflict (rate_id, locale) do nothing`);
      await tx.execute(sql`
        update ${shippingRates} set name = t.name from ${shippingRateTranslations} t
        where t.rate_id = ${shippingRates.id} and t.store_id = ${shippingRates.storeId}
          and t.locale = ${input.defaultLocale} and ${shippingRates.storeId} = ${storeId}`);
      await tx
        .delete(shippingRateTranslations)
        .where(
          and(
            eq(shippingRateTranslations.storeId, storeId),
            eq(shippingRateTranslations.locale, input.defaultLocale),
          ),
        );
      await tx.execute(sql`
        insert into ${variantTranslations} (variant_id, store_id, locale, name)
        select id, store_id, ${existing.defaultLocale}, name from ${variants}
        where store_id = ${storeId}
        on conflict (variant_id, locale) do nothing`);
      await tx.execute(sql`
        update ${variants} set name = t.name from ${variantTranslations} t
        where t.variant_id = ${variants.id} and t.store_id = ${variants.storeId}
          and t.locale = ${input.defaultLocale} and ${variants.storeId} = ${storeId}`);
      await tx
        .delete(variantTranslations)
        .where(
          and(
            eq(variantTranslations.storeId, storeId),
            eq(variantTranslations.locale, input.defaultLocale),
          ),
        );
    }

    const canChangeRegion =
      existing.stripeAccountId === null &&
      input.country !== undefined &&
      input.currency !== undefined;

    const [updated] = await tx
      .update(stores)
      .set({
        name: input.name,
        description: input.description,
        locales: input.locales,
        defaultLocale: input.defaultLocale,
        ...(canChangeRegion
          ? { country: input.country, currency: input.currency }
          : {}),
        ...input.tax,
        ...input.emailAlerts,
      })
      .where(
        and(
          eq(stores.id, storeId),
          eq(stores.ownerId, ownerId),
          isNull(stores.archivedAt),
        ),
      )
      .returning(ownerStoreColumns);

    return updated ? { store: updated } : { error: "not-found" };
  });
}

/** Archives a store so it goes offline and frees an owner slot while keeping its products and orders. */
export async function archiveStore(
  db: Database,
  storeId: string,
  ownerId: string,
) {
  return db.transaction(async (tx) => {
    const now = new Date();
    const [archived] = await tx
      .update(stores)
      .set({ archivedAt: now })
      .where(
        and(
          eq(stores.id, storeId),
          eq(stores.ownerId, ownerId),
          isNull(stores.archivedAt),
        ),
      )
      .returning({ id: stores.id });
    if (!archived) return false;

    await tx
      .update(storeDomains)
      .set({ removedAt: now })
      .where(
        and(eq(storeDomains.storeId, storeId), isNull(storeDomains.removedAt)),
      );
    return true;
  });
}

/** Summarizes active products missing a translation for each given locale. */
export async function listMissingStoreTranslations(
  db: Database,
  store: { id: string; defaultLocale: string; locales: readonly string[] },
) {
  if (store.locales.length === 0) return [];

  const activeProducts = await db.query.products.findMany({
    columns: { id: true },
    where: and(eq(products.storeId, store.id), eq(products.status, "active")),
    orderBy: [desc(products.updatedAt), asc(products.id)],
    with: {
      translations: {
        columns: { locale: true, name: true },
        orderBy: [asc(productTranslations.locale)],
      },
    },
  });

  const byLocale = new Map<
    string,
    {
      locale: string;
      count: number;
      firstProductId: string;
      firstProductName: string;
    }
  >();

  for (const product of activeProducts) {
    const present = new Set(
      product.translations.map((translation) => translation.locale),
    );
    const fallbackName =
      product.translations.find(
        (translation) => translation.locale === store.defaultLocale,
      )?.name ??
      product.translations[0]?.name ??
      "Untitled product";

    for (const locale of store.locales) {
      if (present.has(locale)) continue;
      const existing = byLocale.get(locale);
      if (existing) {
        existing.count += 1;
      } else {
        byLocale.set(locale, {
          locale,
          count: 1,
          firstProductId: product.id,
          firstProductName: fallbackName,
        });
      }
    }
  }

  return store.locales.flatMap((locale) => {
    const entry = byLocale.get(locale);
    return entry ? [entry] : [];
  });
}
