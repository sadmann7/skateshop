import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  sql,
  TransactionRollbackError,
} from "drizzle-orm";
import { randomInt } from "node:crypto";

import type { Database } from "./index.ts";

import { queueOrderEmails } from "./order-emails.ts";
import {
  giftCards,
  giftCardTransactions,
  orderEvents,
  orderItems,
  orders,
  stores,
} from "./schema/index.ts";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

const codeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codeGroups = 4;
const codeGroupLength = 4;

export const maxGiftCardAmounts = 6;

/** Makes a random gift card code of four groups of four letters and digits, leaving out ones that look alike. */
export function generateGiftCardCode() {
  return Array.from({ length: codeGroups }, () =>
    Array.from(
      { length: codeGroupLength },
      () => codeAlphabet[randomInt(codeAlphabet.length)],
    ).join(""),
  ).join("-");
}

/** Reads a gift card code the way a buyer might type it, in any case and with or without dashes and spaces, or returns null when it can't be one. */
export function normalizeGiftCardCode(value: string) {
  const compact = value.toUpperCase().replace(/[\s-]/g, "");
  if (compact.length !== codeGroups * codeGroupLength) return null;
  if (!/^[A-Z0-9]+$/.test(compact)) return null;
  return compact.match(/.{4}/g)?.join("-") ?? null;
}

/** Shows only the last group of a gift card code, for the dashboard and receipts. */
export function maskGiftCardCode(code: string) {
  return `•••• ${code.slice(-codeGroupLength)}`;
}

/** Loads whether a store sells gift cards and the amounts buyers can pick. */
export async function getGiftCardSettings(db: Database, storeId: string) {
  const [store] = await db
    .select({
      hasGiftCards: stores.hasGiftCards,
      amounts: stores.giftCardAmounts,
    })
    .from(stores)
    .where(eq(stores.id, storeId));
  return store;
}

/** Turns gift cards on or off for a store and saves the amounts buyers can pick, smallest first. */
export async function updateGiftCardSettings(
  db: Database,
  storeId: string,
  settings: { hasGiftCards: boolean; amounts: number[] },
) {
  const amounts = [...new Set(settings.amounts)].sort((a, b) => a - b);
  await db
    .update(stores)
    .set({
      hasGiftCards: settings.hasGiftCards && amounts.length > 0,
      giftCardAmounts: amounts,
    })
    .where(eq(stores.id, storeId));
}

/** Lists a store's gift cards that were paid for or issued, newest first. */
export async function listGiftCards(db: Database, storeId: string) {
  return db
    .select({
      id: giftCards.id,
      code: giftCards.code,
      currency: giftCards.currency,
      initialAmount: giftCards.initialAmount,
      balance: giftCards.balance,
      recipientEmail: giftCards.recipientEmail,
      recipientName: giftCards.recipientName,
      activatedAt: giftCards.activatedAt,
      disabledAt: giftCards.disabledAt,
      lastUsedAt: sql<Date | null>`(${db
        .select({ at: sql`max(${giftCardTransactions.createdAt})` })
        .from(giftCardTransactions)
        .where(
          and(
            eq(giftCardTransactions.giftCardId, giftCards.id),
            eq(giftCardTransactions.kind, "redeemed"),
          ),
        )})`.mapWith((value: string | Date) => new Date(value)),
    })
    .from(giftCards)
    .where(
      and(eq(giftCards.storeId, storeId), isNotNull(giftCards.activatedAt)),
    )
    .orderBy(desc(giftCards.activatedAt), desc(giftCards.id));
}

export type GiftCardListItem = Awaited<
  ReturnType<typeof listGiftCards>
>[number];

/** Lists the gift cards an order bought, for the dashboard's order page. */
export async function listOrderGiftCards(
  db: Database,
  storeId: string,
  orderId: string,
) {
  return db
    .select({
      id: giftCards.id,
      code: giftCards.code,
      recipientEmail: giftCards.recipientEmail,
      recipientName: giftCards.recipientName,
    })
    .from(giftCards)
    .where(and(eq(giftCards.storeId, storeId), eq(giftCards.orderId, orderId)))
    .orderBy(asc(giftCards.id));
}

/** Loads a store's paid or issued gift card with every change to its balance, oldest first, and the order each came from. */
export async function getGiftCard(
  db: Database,
  storeId: string,
  giftCardId: string,
) {
  const [card] = await db
    .select({
      id: giftCards.id,
      code: giftCards.code,
      currency: giftCards.currency,
      initialAmount: giftCards.initialAmount,
      balance: giftCards.balance,
      orderId: giftCards.orderId,
      recipientEmail: giftCards.recipientEmail,
      recipientName: giftCards.recipientName,
      senderName: giftCards.senderName,
      message: giftCards.message,
      activatedAt: giftCards.activatedAt,
      disabledAt: giftCards.disabledAt,
    })
    .from(giftCards)
    .where(
      and(
        eq(giftCards.id, giftCardId),
        eq(giftCards.storeId, storeId),
        isNotNull(giftCards.activatedAt),
      ),
    );
  if (!card) return undefined;

  const history = await db
    .select({
      id: giftCardTransactions.id,
      kind: giftCardTransactions.kind,
      amount: giftCardTransactions.amount,
      orderId: giftCardTransactions.orderId,
      orderStatus: orders.status,
      createdAt: giftCardTransactions.createdAt,
    })
    .from(giftCardTransactions)
    .leftJoin(
      orders,
      and(
        eq(orders.id, giftCardTransactions.orderId),
        eq(orders.storeId, giftCardTransactions.storeId),
      ),
    )
    .where(
      and(
        eq(giftCardTransactions.giftCardId, card.id),
        eq(giftCardTransactions.storeId, storeId),
      ),
    )
    .orderBy(asc(giftCardTransactions.createdAt), asc(giftCardTransactions.id));
  return { ...card, history };
}

export type GiftCardDetail = NonNullable<
  Awaited<ReturnType<typeof getGiftCard>>
>;

/** Stops or restarts a store's gift card from being used at checkout. Checkouts already holding part of its balance keep it. */
export async function setGiftCardDisabled(
  db: Database,
  storeId: string,
  giftCardId: string,
  isDisabled: boolean,
) {
  const rows = await db
    .update(giftCards)
    .set({
      disabledAt: isDisabled
        ? sql`coalesce(${giftCards.disabledAt}, now())`
        : null,
    })
    .where(
      and(
        eq(giftCards.id, giftCardId),
        eq(giftCards.storeId, storeId),
        isNotNull(giftCards.activatedAt),
      ),
    )
    .returning({ id: giftCards.id });
  return rows.length > 0;
}

export interface NewGiftCard {
  storeId: string;
  currency: string;
  amount: number;
  locale: string;
  orderId?: string | null;
  recipientEmail?: string | null;
  recipientName?: string | null;
  senderName?: string | null;
  message?: string | null;
}

/** Adds a gift card that can't be used until it's activated, with a new random code, retrying on the rare code already taken in the store. */
export async function addGiftCard(
  tx: Database | Transaction,
  card: NewGiftCard,
) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const [row] = await tx
      .insert(giftCards)
      .values({
        storeId: card.storeId,
        code: generateGiftCardCode(),
        currency: card.currency,
        initialAmount: card.amount,
        balance: 0,
        orderId: card.orderId ?? null,
        recipientEmail: card.recipientEmail ?? null,
        recipientName: card.recipientName ?? null,
        senderName: card.senderName ?? null,
        message: card.message ?? null,
        locale: card.locale,
      })
      .onConflictDoNothing({ target: [giftCards.storeId, giftCards.code] })
      .returning({ id: giftCards.id, code: giftCards.code });
    if (row) return row;
  }
  throw new Error("Could not find a free gift card code");
}

/** Activates a gift card once, loading its full amount as its balance. */
export async function activateGiftCard(
  tx: Database | Transaction,
  card: { id: string; storeId: string },
  now = new Date(),
) {
  const [row] = await tx
    .update(giftCards)
    .set({ activatedAt: now, balance: giftCards.initialAmount })
    .where(
      and(
        eq(giftCards.id, card.id),
        eq(giftCards.storeId, card.storeId),
        isNull(giftCards.activatedAt),
      ),
    )
    .returning({
      id: giftCards.id,
      initialAmount: giftCards.initialAmount,
      orderId: giftCards.orderId,
    });
  if (!row) return false;
  await tx.insert(giftCardTransactions).values({
    giftCardId: row.id,
    storeId: card.storeId,
    kind: "issued",
    amount: row.initialAmount,
    orderId: row.orderId,
    createdAt: now,
  });
  return true;
}

export interface GiftCardPurchase {
  id: string;
  storeId: string;
  stripeAccountId: string;
  stripeCheckoutSessionId: string;
  locale: string;
  currency: string;
  amount: number;
  itemName: string;
  itemDescription: string;
  recipientEmail: string;
  recipientName: string | null;
  senderName: string | null;
  message: string | null;
}

/** Records a pending order for one gift card with the card it pays for, which stays unusable until the order is paid, or returns false when the store stopped selling cards or that amount. */
export async function reserveGiftCardOrder(
  db: Database,
  purchase: GiftCardPurchase,
) {
  return db
    .transaction(async (tx) => {
      const [store] = await tx
        .select({
          hasGiftCards: stores.hasGiftCards,
          amounts: stores.giftCardAmounts,
          currency: stores.currency,
        })
        .from(stores)
        .where(and(eq(stores.id, purchase.storeId), isNull(stores.archivedAt)))
        .for("share");
      if (
        !store?.hasGiftCards ||
        store.currency !== purchase.currency ||
        !store.amounts.includes(purchase.amount)
      ) {
        return tx.rollback();
      }

      await tx.insert(orders).values({
        id: purchase.id,
        storeId: purchase.storeId,
        stripeAccountId: purchase.stripeAccountId,
        stripeCheckoutSessionId: purchase.stripeCheckoutSessionId,
        locale: purchase.locale,
        currency: purchase.currency,
        subtotal: purchase.amount,
        total: purchase.amount,
      });
      await tx.insert(orderItems).values({
        orderId: purchase.id,
        storeId: purchase.storeId,
        variantId: null,
        productName: purchase.itemName,
        variantName: purchase.itemDescription,
        unitPrice: purchase.amount,
        quantity: 1,
      });
      await addGiftCard(tx, {
        storeId: purchase.storeId,
        currency: purchase.currency,
        amount: purchase.amount,
        locale: purchase.locale,
        orderId: purchase.id,
        recipientEmail: purchase.recipientEmail,
        recipientName: purchase.recipientName,
        senderName: purchase.senderName,
        message: purchase.message,
      });
      await tx.insert(orderEvents).values({
        orderId: purchase.id,
        storeId: purchase.storeId,
        kind: "placed",
        actor: "buyer",
      });
      return true;
    })
    .catch((error: unknown) => {
      if (error instanceof TransactionRollbackError) return false;
      throw error;
    });
}

/** Activates the gift cards a just-paid order bought and queues each one's email to its recipient. */
export async function activateOrderGiftCards(
  tx: Transaction,
  order: { id: string; storeId: string },
) {
  const cards = await tx
    .select({ id: giftCards.id })
    .from(giftCards)
    .where(
      and(
        eq(giftCards.orderId, order.id),
        eq(giftCards.storeId, order.storeId),
        isNull(giftCards.activatedAt),
      ),
    );
  for (const card of cards) {
    if (await activateGiftCard(tx, { id: card.id, storeId: order.storeId })) {
      await queueOrderEmails(tx, order, [
        { kind: "gift_card", key: `gift_card:${card.id}` },
      ]);
    }
  }
}

/** Takes what was refunded on an order that bought gift cards off those cards, as far as their balance allows, counting what earlier refunds already took. */
export async function voidRefundedGiftCards(
  tx: Transaction,
  order: { id: string; storeId: string },
  refundedAmount: number,
) {
  const cards = await tx
    .select({
      id: giftCards.id,
      balance: giftCards.balance,
      initialAmount: giftCards.initialAmount,
    })
    .from(giftCards)
    .where(
      and(
        eq(giftCards.orderId, order.id),
        eq(giftCards.storeId, order.storeId),
        isNotNull(giftCards.activatedAt),
      ),
    )
    .orderBy(asc(giftCards.id))
    .for("update");
  if (cards.length === 0) return;

  const [voided] = await tx
    .select({
      amount:
        sql<number>`coalesce(-sum(${giftCardTransactions.amount}), 0)`.mapWith(
          Number,
        ),
    })
    .from(giftCardTransactions)
    .where(
      and(
        inArray(
          giftCardTransactions.giftCardId,
          cards.map((card) => card.id),
        ),
        eq(giftCardTransactions.storeId, order.storeId),
        eq(giftCardTransactions.kind, "voided"),
      ),
    );
  const bought = cards.reduce((sum, card) => sum + card.initialAmount, 0);
  let left = Math.min(refundedAmount, bought) - (voided?.amount ?? 0);
  for (const card of cards) {
    const amount = Math.min(left, card.balance);
    if (amount <= 0) continue;
    await tx
      .update(giftCards)
      .set({ balance: sql`${giftCards.balance} - ${amount}` })
      .where(eq(giftCards.id, card.id));
    await tx.insert(giftCardTransactions).values({
      giftCardId: card.id,
      storeId: order.storeId,
      kind: "voided",
      amount: -amount,
      orderId: order.id,
    });
    left -= amount;
  }
}
