import { createHash } from "node:crypto";

import type { orderItems, orders, ShippingAddress } from "./schema/index.ts";

const minuteMs = 60 * 1000;
const hourMs = 60 * minuteMs;
const dayMs = 24 * hourMs;

/** The days back from the seed time that demo orders spread across. */
export const demoOrderDays = 45;

export function seedId(key: string) {
  const hex = createHash("sha256")
    .update(`skateshop-seed:${key}`)
    .digest("hex");
  const variant = ((Number.parseInt(hex[16] ?? "0", 16) & 0x3) | 0x8).toString(
    16,
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function createRandom(key: string) {
  let state = createHash("sha256").update(key).digest().readUInt32LE(0);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

interface OrderVariant {
  id: string;
  productName: string;
  variantName: string;
  price: number;
}

interface OrderStore {
  id: string;
  slug: string;
  currency: string;
  defaultLocale: string;
  orderCount: number;
  trackingPrefix: string;
  buyers: { email: string; locale: string; address: ShippingAddress }[];
  shippingRates: { name: string; amount: number }[];
}

type OrderOutcome = "paid" | "fulfilled" | "canceled" | "refunded" | "partial";

function pickOutcome(ageDays: number, roll: number): OrderOutcome {
  if (roll < 0.1) return "canceled";
  if (ageDays < 2) return "paid";
  if (ageDays < 4) return roll < 0.55 ? "paid" : "fulfilled";
  if (roll < 0.17) return "refunded";
  if (roll < 0.21) return "partial";
  return "fulfilled";
}

/** Builds a store's demo orders across the last 45 days, with the same rows on every run at the same time. */
export function buildDemoOrders(
  store: OrderStore,
  variants: OrderVariant[],
  now: Date,
) {
  const random = createRandom(store.slug);
  const pick = <T>(items: T[]) => {
    const item = items[Math.floor(random() * items.length)];
    if (item === undefined) throw new Error("Cannot pick from an empty list.");
    return item;
  };

  const orderRows: (typeof orders.$inferInsert)[] = [];
  const itemRows: (typeof orderItems.$inferInsert)[] = [];

  for (let index = 0; index < store.orderCount; index++) {
    const key = `${store.slug}:order:${index}`;
    const ageDays = demoOrderDays * (1 - index / store.orderCount) ** 1.4;
    const createdAt = new Date(
      now.getTime() - Math.max(ageDays * dayMs, 20 * minuteMs),
    );
    const outcome = pickOutcome(ageDays, random());
    const buyer = pick(store.buyers);
    const rate = pick(store.shippingRates);

    const lines = new Map<
      string,
      { variant: OrderVariant; quantity: number }
    >();
    const lineCount = 1 + Math.floor(random() * random() * 3);
    for (let line = 0; line < lineCount; line++) {
      const variant = pick(variants);
      const quantity = random() < 0.8 ? 1 : 2;
      const existing = lines.get(variant.id);
      lines.set(variant.id, {
        variant,
        quantity: (existing?.quantity ?? 0) + quantity,
      });
    }

    const orderId = seedId(key);
    const items = [...lines.values()];
    const subtotal = items.reduce(
      (sum, { variant, quantity }) => sum + variant.price * quantity,
      0,
    );
    const isCanceled = outcome === "canceled";
    const shippingTotal = isCanceled ? 0 : rate.amount;
    const total = subtotal + shippingTotal;

    const paidAt = isCanceled
      ? null
      : new Date(createdAt.getTime() + (2 + random() * 6) * minuteMs);
    const shippedAt =
      paidAt && outcome !== "paid"
        ? new Date(
            Math.min(
              paidAt.getTime() + (18 + random() * 30) * hourMs,
              now.getTime(),
            ),
          )
        : null;
    const refundedAt =
      shippedAt && (outcome === "refunded" || outcome === "partial")
        ? new Date(
            Math.min(
              shippedAt.getTime() + (2 + random() * 4) * dayMs,
              now.getTime(),
            ),
          )
        : null;
    const firstLine = items[0];
    const refundedAmount =
      outcome === "refunded"
        ? total
        : outcome === "partial" && firstLine
          ? Math.min(firstLine.variant.price, Math.floor(total / 2))
          : 0;
    const status =
      outcome === "partial"
        ? "fulfilled"
        : outcome === "refunded"
          ? "refunded"
          : outcome;
    const reference = orderId.replaceAll("-", "").slice(0, 24);

    orderRows.push({
      id: orderId,
      storeId: store.id,
      status,
      email: isCanceled ? null : buyer.email,
      locale: buyer.locale,
      currency: store.currency,
      subtotal,
      total,
      stripeAccountId: `acct_seed_${store.slug}`,
      stripeCheckoutSessionId: `cs_test_seed_${reference}`,
      stripePaymentIntentId: paidAt ? `pi_seed_${reference}` : null,
      shippingAddress: isCanceled ? null : buyer.address,
      shippingTotal,
      shippingRateName: isCanceled ? null : rate.name,
      trackingNumber: shippedAt
        ? `${store.trackingPrefix}${reference.slice(0, 10).toUpperCase()}`
        : null,
      refundedAmount,
      paidAt,
      shippedAt,
      refundedAt: outcome === "refunded" ? refundedAt : null,
      createdAt,
      updatedAt: refundedAt ?? shippedAt ?? paidAt ?? createdAt,
    });
    items.forEach(({ variant, quantity }, position) => {
      itemRows.push({
        id: seedId(`${key}:item:${position}`),
        orderId,
        storeId: store.id,
        variantId: variant.id,
        productName: variant.productName,
        variantName: variant.variantName,
        unitPrice: variant.price,
        quantity,
      });
    });
  }

  return { orders: orderRows, items: itemRows };
}
