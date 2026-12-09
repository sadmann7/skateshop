import {
  aliasedTable,
  and,
  type AnyColumn,
  count,
  desc,
  eq,
  exists,
  inArray,
  isNull,
  ne,
  type SQL,
} from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  discountCodes,
  type DiscountKind,
  type Order,
  orders,
  stores,
} from "./schema/index.ts";

export const usedOrderStatuses: Order["status"][] = [
  "paid",
  "fulfilled",
  "refunded",
];

export interface DiscountTerms {
  code: string;
  kind: DiscountKind;
  percentOff: number | null;
  amountOff: number | null;
  currency: string;
  minimumAmount: number | null;
  maxRedemptions: number | null;
  expiresAt: Date | null;
}

export interface StripeDiscount {
  stripeAccountId: string;
  stripeCouponId: string;
  stripePromotionCodeId: string;
}

const otherStores = aliasedTable(stores, "other_stores");

/** Matches a Stripe account that another open store also uses, as demo stores can, where a promotion code would work in both. */
export function isStripeAccountShared(
  db: Database,
  store: { id: AnyColumn | string; stripeAccountId: AnyColumn | string },
) {
  return exists(
    db
      .select({ id: otherStores.id })
      .from(otherStores)
      .where(
        and(
          eq(otherStores.stripeAccountId, store.stripeAccountId),
          ne(otherStores.id, store.id),
          isNull(otherStores.archivedAt),
        ),
      ),
  );
}

/** Tells whether another store uses this store's Stripe account, as the demo stores do. */
export async function sharesStripeAccount(
  db: Database,
  store: { id: string; stripeAccountId: string },
) {
  const [row] = await db
    .select({ isShared: isStripeAccountShared(db, store).mapWith(Boolean) })
    .from(stores)
    .where(eq(stores.id, store.id));
  return row?.isShared ?? false;
}

function liveCode(storeId: string, id: string) {
  return and(
    eq(discountCodes.id, id),
    eq(discountCodes.storeId, storeId),
    isNull(discountCodes.deletedAt),
  );
}

/** Lists a store's discount codes, newest first, with how many paid orders used each. */
export async function listDiscountCodes(db: Database, storeId: string) {
  return db
    .select({
      id: discountCodes.id,
      code: discountCodes.code,
      kind: discountCodes.kind,
      percentOff: discountCodes.percentOff,
      amountOff: discountCodes.amountOff,
      currency: discountCodes.currency,
      minimumAmount: discountCodes.minimumAmount,
      maxRedemptions: discountCodes.maxRedemptions,
      expiresAt: discountCodes.expiresAt,
      endedAt: discountCodes.endedAt,
      createdAt: discountCodes.createdAt,
      uses: count(orders.id),
    })
    .from(discountCodes)
    .leftJoin(
      orders,
      and(
        eq(orders.discountCodeId, discountCodes.id),
        eq(orders.storeId, discountCodes.storeId),
        inArray(orders.status, usedOrderStatuses),
      ),
    )
    .where(
      and(eq(discountCodes.storeId, storeId), isNull(discountCodes.deletedAt)),
    )
    .groupBy(discountCodes.id)
    .orderBy(desc(discountCodes.createdAt), desc(discountCodes.id));
}

export type DiscountCodeListItem = Awaited<
  ReturnType<typeof listDiscountCodes>
>[number];

/** Loads one of a store's discount codes with its Stripe IDs and how many paid orders used it. */
export async function getDiscountCode(
  db: Database,
  storeId: string,
  id: string,
) {
  const [code] = await db
    .select()
    .from(discountCodes)
    .where(liveCode(storeId, id));
  if (!code) return undefined;

  const [used] = await db
    .select({ count: count() })
    .from(orders)
    .where(
      and(
        eq(orders.storeId, storeId),
        eq(orders.discountCodeId, id),
        inArray(orders.status, usedOrderStatuses),
      ),
    );
  return { ...code, uses: used?.count ?? 0 };
}

function selectCartDiscountCode(
  db: Database,
  storeId: string,
  match: SQL | undefined,
) {
  return db
    .select({
      id: discountCodes.id,
      code: discountCodes.code,
      kind: discountCodes.kind,
      percentOff: discountCodes.percentOff,
      amountOff: discountCodes.amountOff,
      minimumAmount: discountCodes.minimumAmount,
      maxRedemptions: discountCodes.maxRedemptions,
      expiresAt: discountCodes.expiresAt,
      endedAt: discountCodes.endedAt,
      deletedAt: discountCodes.deletedAt,
      stripePromotionCodeId: discountCodes.stripePromotionCodeId,
      uses: count(orders.id),
    })
    .from(discountCodes)
    .innerJoin(
      stores,
      and(
        eq(stores.id, discountCodes.storeId),
        eq(stores.stripeAccountId, discountCodes.stripeAccountId),
        eq(stores.currency, discountCodes.currency),
      ),
    )
    .leftJoin(
      orders,
      and(
        eq(orders.discountCodeId, discountCodes.id),
        eq(orders.storeId, discountCodes.storeId),
        inArray(orders.status, usedOrderStatuses),
      ),
    )
    .where(and(eq(discountCodes.storeId, storeId), match))
    .groupBy(discountCodes.id);
}

/** Finds the code a buyer typed for a store, on the store's Stripe account and in its currency, with how many paid orders used it. */
export async function findCartDiscountCode(
  db: Database,
  storeId: string,
  code: string,
) {
  const [found] = await selectCartDiscountCode(
    db,
    storeId,
    and(eq(discountCodes.code, code), isNull(discountCodes.deletedAt)),
  );
  return found;
}

/** Loads a code a buyer already applied to their cart, even once deleted, so the cart can say it no longer works. */
export async function getCartDiscountCode(
  db: Database,
  storeId: string,
  id: string,
) {
  const [found] = await selectCartDiscountCode(
    db,
    storeId,
    eq(discountCodes.id, id),
  );
  return found;
}

export type CartDiscountCode = NonNullable<
  Awaited<ReturnType<typeof findCartDiscountCode>>
>;

/** Tells whether a store already has a code with this text, other than the one being edited. */
export async function isDiscountCodeTaken(
  db: Database,
  storeId: string,
  code: string,
  exceptId?: string,
) {
  const [existing] = await db
    .select({ id: discountCodes.id })
    .from(discountCodes)
    .where(
      and(
        eq(discountCodes.storeId, storeId),
        eq(discountCodes.code, code),
        isNull(discountCodes.deletedAt),
        exceptId ? ne(discountCodes.id, exceptId) : undefined,
      ),
    );
  return Boolean(existing);
}

/** Records a discount code already created in Stripe, or returns null when the store has that code already. */
export async function addDiscountCode(
  db: Database,
  storeId: string,
  id: string,
  terms: DiscountTerms,
  stripe: StripeDiscount,
) {
  const [added] = await db
    .insert(discountCodes)
    .values({ id, storeId, ...terms, ...stripe })
    .onConflictDoNothing()
    .returning({ id: discountCodes.id });
  return added?.id ?? null;
}

/** Points a store's code that hasn't ended at new terms and the Stripe objects that carry them. */
export async function replaceDiscountCode(
  db: Database,
  storeId: string,
  id: string,
  terms: DiscountTerms,
  stripe: StripeDiscount,
) {
  const updated = await db
    .update(discountCodes)
    .set({ ...terms, ...stripe })
    .where(and(liveCode(storeId, id), isNull(discountCodes.endedAt)))
    .returning({ id: discountCodes.id });
  return updated.length > 0;
}

/** Ends a store's code once, so buyers can no longer use it, and returns its Stripe IDs. */
export async function endDiscountCode(
  db: Database,
  storeId: string,
  id: string,
) {
  const [ended] = await db
    .update(discountCodes)
    .set({ endedAt: new Date() })
    .where(and(liveCode(storeId, id), isNull(discountCodes.endedAt)))
    .returning({
      stripeAccountId: discountCodes.stripeAccountId,
      stripeCouponId: discountCodes.stripeCouponId,
      stripePromotionCodeId: discountCodes.stripePromotionCodeId,
    });
  return ended ?? null;
}

/** Removes a store's code from its list while orders that used it keep pointing to it, and returns its Stripe IDs. */
export async function deleteDiscountCode(
  db: Database,
  storeId: string,
  id: string,
) {
  const [deleted] = await db
    .update(discountCodes)
    .set({ deletedAt: new Date() })
    .where(liveCode(storeId, id))
    .returning({
      stripeAccountId: discountCodes.stripeAccountId,
      stripeCouponId: discountCodes.stripeCouponId,
      stripePromotionCodeId: discountCodes.stripePromotionCodeId,
    });
  return deleted ?? null;
}
