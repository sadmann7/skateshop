import type { Stripe } from "stripe";

import type { DiscountTerms, StripeDiscount } from "./discounts.ts";
import type { discountCodes, DiscountKind, orders } from "./schema/index.ts";

import { seedId } from "./seed-orders.ts";

const dayMs = 24 * 60 * 60 * 1000;

export interface DemoDiscount {
  code: string;
  kind: DiscountKind;
  value: number;
  minimumAmount?: number;
  maxRedemptions?: number;
  createdDaysAgo: number;
  expiresInDays?: number;
  endedDaysAgo?: number;
  uses: number;
}

export const demoDiscounts: Record<string, DemoDiscount[]> = {
  kickflip: [
    {
      code: "WELCOME10",
      kind: "percent",
      value: 10,
      createdDaysAgo: 44,
      uses: 6,
    },
    {
      code: "SKATE15",
      kind: "amount",
      value: 1500,
      minimumAmount: 10_000,
      createdDaysAgo: 30,
      expiresInDays: 30,
      uses: 2,
    },
    {
      code: "HOLIDAY20",
      kind: "percent",
      value: 20,
      createdDaysAgo: 40,
      expiresInDays: -3,
      uses: 3,
    },
    {
      code: "LAUNCH25",
      kind: "percent",
      value: 25,
      maxRedemptions: 5,
      createdDaysAgo: 42,
      uses: 5,
    },
    {
      code: "SPRING30",
      kind: "percent",
      value: 30,
      createdDaysAgo: 45,
      endedDaysAgo: 30,
      uses: 1,
    },
  ],
};

export function getDemoDiscountId(slug: string, code: string) {
  return seedId(`${slug}:discount:${code}`);
}

export function getDemoDiscountTerms(
  discount: DemoDiscount,
  currency: string,
  now: Date,
): DiscountTerms {
  return {
    code: discount.code,
    kind: discount.kind,
    percentOff: discount.kind === "percent" ? discount.value : null,
    amountOff: discount.kind === "amount" ? discount.value : null,
    currency,
    minimumAmount: discount.minimumAmount ?? null,
    maxRedemptions: discount.maxRedemptions ?? null,
    expiresAt:
      discount.expiresInDays === undefined
        ? null
        : new Date(now.getTime() + discount.expiresInDays * dayMs),
  };
}

export function isDemoDiscountLive(discount: DemoDiscount) {
  return (
    discount.endedDaysAgo === undefined &&
    (discount.expiresInDays === undefined || discount.expiresInDays > 0) &&
    (discount.maxRedemptions === undefined ||
      discount.uses < discount.maxRedemptions)
  );
}

export interface StripePromotion {
  id: string;
  isActive: boolean;
  couponId: string | null;
  discountCodeId: string | null;
  kind: DiscountKind | null;
  value: number | null;
  currency: string | null;
  minimumAmount: number | null;
  maxRedemptions: number | null;
  expiresAt: Date | null;
}

export interface DemoDiscountStripe {
  findPromotions(accountId: string, code: string): Promise<StripePromotion[]>;
  deactivate(accountId: string, promotionId: string): Promise<void>;
  create(
    accountId: string,
    discountId: string,
    terms: DiscountTerms,
    isActive: boolean,
  ): Promise<StripeDiscount>;
}

export interface ProvisionedDiscount {
  stripe: StripeDiscount;
  expiresAt: Date | null;
}

const minReuseDays = 7;

function canReuse(
  promotion: StripePromotion,
  discountId: string,
  terms: DiscountTerms,
  isActive: boolean,
  now: Date,
) {
  if (
    promotion.discountCodeId !== discountId ||
    !promotion.couponId ||
    promotion.isActive !== isActive ||
    promotion.kind !== terms.kind ||
    promotion.value !== (terms.percentOff ?? terms.amountOff) ||
    promotion.minimumAmount !== terms.minimumAmount ||
    promotion.maxRedemptions !== null ||
    (terms.kind === "amount" && promotion.currency !== terms.currency)
  ) {
    return false;
  }
  if (!isActive) return true;
  if (!terms.expiresAt) return promotion.expiresAt === null;
  return (
    promotion.expiresAt !== null &&
    promotion.expiresAt.getTime() >= now.getTime() + minReuseDays * dayMs
  );
}

// Seeds of other databases share the sandbox account and point at the same
// promotion codes, so a code is reused while its terms still fit and replaced
// only when they don't. Codes made by hand there are left alone, and a live
// demo code is skipped when one of them already holds its name.
export async function provisionDemoDiscounts(
  stripe: DemoDiscountStripe,
  accountId: string,
  store: { slug: string; currency: string },
  now: Date,
) {
  const provisioned = new Map<string, ProvisionedDiscount>();
  const skipped: string[] = [];

  for (const discount of demoDiscounts[store.slug] ?? []) {
    const discountId = getDemoDiscountId(store.slug, discount.code);
    const terms = getDemoDiscountTerms(discount, store.currency, now);
    const isActive = isDemoDiscountLive(discount);
    const promotions = await stripe.findPromotions(accountId, discount.code);

    const reusable = promotions.find((promotion) =>
      canReuse(promotion, discountId, terms, isActive, now),
    );
    if (reusable?.couponId) {
      provisioned.set(discountId, {
        stripe: {
          stripeAccountId: accountId,
          stripeCouponId: reusable.couponId,
          stripePromotionCodeId: reusable.id,
        },
        expiresAt: isActive ? reusable.expiresAt : terms.expiresAt,
      });
      continue;
    }

    const active = promotions.filter((promotion) => promotion.isActive);
    if (
      isActive &&
      active.some((promotion) => promotion.discountCodeId !== discountId)
    ) {
      skipped.push(discount.code);
      continue;
    }
    for (const promotion of active) {
      if (promotion.discountCodeId === discountId) {
        await stripe.deactivate(accountId, promotion.id);
      }
    }
    provisioned.set(discountId, {
      stripe: await stripe.create(accountId, discountId, terms, isActive),
      expiresAt: terms.expiresAt,
    });
  }

  return { provisioned, skipped };
}

function toPromotion(promotion: Stripe.PromotionCode): StripePromotion {
  const coupon = promotion.promotion.coupon;
  const couponObject = coupon && typeof coupon !== "string" ? coupon : null;
  return {
    id: promotion.id,
    isActive: promotion.active,
    couponId: typeof coupon === "string" ? coupon : (coupon?.id ?? null),
    discountCodeId: promotion.metadata?.discountCodeId ?? null,
    kind: couponObject?.percent_off
      ? "percent"
      : couponObject?.amount_off
        ? "amount"
        : null,
    value: couponObject?.percent_off ?? couponObject?.amount_off ?? null,
    currency: couponObject?.currency ?? null,
    minimumAmount: promotion.restrictions.minimum_amount ?? null,
    maxRedemptions: promotion.max_redemptions ?? null,
    expiresAt: promotion.expires_at
      ? new Date(promotion.expires_at * 1000)
      : null,
  };
}

export function createDemoDiscountStripe(stripe: Stripe): DemoDiscountStripe {
  return {
    async findPromotions(accountId, code) {
      const promotions = await stripe.promotionCodes.list(
        { code, limit: 100, expand: ["data.promotion.coupon"] },
        { stripeAccount: accountId },
      );
      return promotions.data.map(toPromotion);
    },
    async deactivate(accountId, promotionId) {
      await stripe.promotionCodes.update(
        promotionId,
        { active: false },
        { stripeAccount: accountId },
      );
    },
    async create(accountId, discountId, terms, isActive) {
      const stripeAccount = { stripeAccount: accountId };
      const coupon = await stripe.coupons.create(
        terms.kind === "percent"
          ? {
              duration: "once",
              name: terms.code,
              percent_off: terms.percentOff ?? 0,
            }
          : {
              duration: "once",
              name: terms.code,
              amount_off: terms.amountOff ?? 0,
              currency: terms.currency,
            },
        stripeAccount,
      );
      const promotionCode = await stripe.promotionCodes.create(
        {
          promotion: { type: "coupon", coupon: coupon.id },
          code: terms.code,
          active: isActive,
          metadata: { discountCodeId: discountId },
          ...(isActive && terms.expiresAt
            ? { expires_at: Math.floor(terms.expiresAt.getTime() / 1000) }
            : {}),
          ...(terms.minimumAmount !== null
            ? {
                restrictions: {
                  minimum_amount: terms.minimumAmount,
                  minimum_amount_currency: terms.currency,
                },
              }
            : {}),
        },
        stripeAccount,
      );
      return {
        stripeAccountId: accountId,
        stripeCouponId: coupon.id,
        stripePromotionCodeId: promotionCode.id,
      };
    },
  };
}

type DemoOrder = typeof orders.$inferInsert;

const usedStatuses = new Set<DemoOrder["status"]>(["paid", "fulfilled"]);

export function applyDemoDiscountUses(
  demoOrders: DemoOrder[],
  row: typeof discountCodes.$inferInsert & { id: string },
  uses: number,
  now: Date,
) {
  const startsAt = row.createdAt?.getTime() ?? 0;
  const endsAt = Math.min(
    row.expiresAt?.getTime() ?? Infinity,
    row.endedAt?.getTime() ?? Infinity,
    now.getTime(),
  );
  const eligible = demoOrders
    .filter(
      (order) =>
        usedStatuses.has(order.status) &&
        !order.discountCodeId &&
        !order.refundedAmount &&
        order.createdAt !== undefined &&
        order.createdAt.getTime() >= startsAt &&
        order.createdAt.getTime() < endsAt &&
        order.subtotal >= (row.minimumAmount ?? 0),
    )
    .sort(
      (a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0),
    );

  if (eligible.length < uses) {
    throw new Error(
      `${row.code} needs ${uses} demo orders it could apply to, but only ${eligible.length} fit.`,
    );
  }
  for (const order of eligible.slice(0, uses)) {
    const discountTotal =
      row.kind === "percent"
        ? Math.round((order.subtotal * (row.percentOff ?? 0)) / 100)
        : Math.min(row.amountOff ?? 0, order.subtotal);
    order.discountCodeId = row.id;
    order.discountCode = row.code;
    order.discountTotal = discountTotal;
    order.total = order.subtotal - discountTotal + (order.shippingTotal ?? 0);
  }
}
