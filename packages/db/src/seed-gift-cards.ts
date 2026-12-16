import { createHash } from "node:crypto";

import type {
  giftCards,
  giftCardTransactions,
  orders,
} from "./schema/index.ts";

import { seedId } from "./seed-orders.ts";

const dayMs = 24 * 60 * 60 * 1000;
const codeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

interface DemoGiftCard {
  key: string;
  amount: number;
  recipientName: string;
  recipientEmail: string;
  senderName: string;
  message?: string;
  activatedDaysAgo: number;
  redeemed?: number[];
  isDisabled?: boolean;
}

export const demoGiftCards: Record<string, DemoGiftCard[]> = {
  kickflip: [
    {
      key: "birthday",
      amount: 5000,
      recipientName: "Maya Chen",
      recipientEmail: "maya.chen@example.com",
      senderName: "Sam",
      message: "Happy birthday! New wheels are on me.",
      activatedDaysAgo: 2,
    },
    {
      key: "graduation",
      amount: 10_000,
      recipientName: "Jordan Lee",
      recipientEmail: "jordan.lee@example.com",
      senderName: "Mom and Dad",
      activatedDaysAgo: 21,
      redeemed: [6500],
    },
    {
      key: "spent",
      amount: 2500,
      recipientName: "Alex Rivera",
      recipientEmail: "alex.rivera@example.com",
      senderName: "Taylor",
      activatedDaysAgo: 34,
      redeemed: [1800, 700],
    },
    {
      key: "lost",
      amount: 5000,
      recipientName: "Riley Park",
      recipientEmail: "riley.park@example.com",
      senderName: "Kickflip Supply",
      activatedDaysAgo: 40,
      isDisabled: true,
    },
  ],
};

/** Makes the same code for a demo card on every seed, so links and screenshots stay stable. */
export function getDemoGiftCardCode(storeSlug: string, key: string) {
  const bytes = createHash("sha256")
    .update(`skateshop-seed:gift-card:${storeSlug}:${key}`)
    .digest();
  const characters = Array.from(
    bytes.subarray(0, 16),
    (byte) => codeAlphabet[byte % codeAlphabet.length],
  ).join("");
  return characters.match(/.{4}/g)?.join("-") ?? characters;
}

type OrderRow = typeof orders.$inferInsert;

/** Builds a store's demo gift cards and their history, spending each redemption on a paid demo order that has room for it. */
export function buildDemoGiftCards(
  store: { id: string; slug: string; currency: string; defaultLocale: string },
  demoOrders: OrderRow[],
  now: Date,
) {
  const cards: (typeof giftCards.$inferInsert)[] = [];
  const transactions: (typeof giftCardTransactions.$inferInsert)[] = [];
  const used = new Set<string>();

  for (const card of demoGiftCards[store.slug] ?? []) {
    const id = seedId(`${store.slug}:gift-card:${card.key}`);
    const activatedAt = new Date(now.getTime() - card.activatedDaysAgo * dayMs);
    let balance = card.amount;
    cards.push({
      id,
      storeId: store.id,
      code: getDemoGiftCardCode(store.slug, card.key),
      currency: store.currency,
      initialAmount: card.amount,
      balance,
      recipientEmail: card.recipientEmail,
      recipientName: card.recipientName,
      senderName: card.senderName,
      message: card.message ?? null,
      locale: store.defaultLocale,
      activatedAt,
      disabledAt: card.isDisabled
        ? new Date(activatedAt.getTime() + dayMs)
        : null,
      createdAt: activatedAt,
    });
    transactions.push({
      giftCardId: id,
      storeId: store.id,
      kind: "issued",
      amount: card.amount,
      createdAt: activatedAt,
    });

    for (const amount of card.redeemed ?? []) {
      const order = demoOrders.find(
        (candidate) =>
          candidate.id &&
          !used.has(candidate.id) &&
          !candidate.discountCodeId &&
          !candidate.refundedAmount &&
          (candidate.status === "paid" || candidate.status === "fulfilled") &&
          candidate.paidAt &&
          candidate.paidAt > activatedAt &&
          candidate.total >= amount,
      );
      if (!order?.id || !order.paidAt) continue;
      used.add(order.id);
      order.total -= amount;
      order.giftCardTotal = amount;
      balance -= amount;
      transactions.push({
        giftCardId: id,
        storeId: store.id,
        kind: "redeemed",
        amount: -amount,
        orderId: order.id,
        createdAt: order.paidAt,
      });
    }
    const row = cards.at(-1);
    if (row) row.balance = balance;
  }
  return { cards, transactions };
}
