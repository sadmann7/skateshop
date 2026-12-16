import { and, asc, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";

import type { Database } from "./index.ts";

import {
  giftCards,
  giftCardTransactions,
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
