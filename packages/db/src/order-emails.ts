import {
  and,
  asc,
  count,
  eq,
  isNotNull,
  isNull,
  lt,
  notInArray,
  or,
  sql,
} from "drizzle-orm";

import type { Database } from "./index.ts";

import { storeVerifiedDomain } from "./domains.ts";
import { getStoreOrder } from "./orders.ts";
import {
  giftCards,
  type OrderEmailKind,
  orderEmails,
  orders,
  stores,
  users,
} from "./schema/index.ts";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

const claimLeaseMs = 5 * 60 * 1000;

/** The order emails that go to the store's owner rather than the buyer. */
export const ownerEmailKinds: ReadonlySet<OrderEmailKind> = new Set([
  "new_order",
  "low_stock",
]);

export interface QueuedOrderEmail {
  kind: OrderEmailKind;
  key: string;
  amount?: number;
  refundedTotal?: number;
}

export async function queueOrderEmails(
  tx: Transaction,
  order: { id: string; storeId: string },
  emails: QueuedOrderEmail[],
) {
  if (emails.length === 0) return;
  await tx
    .insert(orderEmails)
    .values(
      emails.map((email) => ({
        orderId: order.id,
        storeId: order.storeId,
        kind: email.kind,
        key: email.key,
        amount: email.amount ?? null,
        refundedTotal: email.refundedTotal ?? null,
      })),
    )
    .onConflictDoNothing({ target: [orderEmails.orderId, orderEmails.key] });
}

export async function queueRefundEmail(
  tx: Transaction,
  order: { id: string; storeId: string },
  refund: { amount: number; refundedTotal: number },
) {
  const [row] = await tx
    .select({ count: count() })
    .from(orderEmails)
    .where(
      and(
        eq(orderEmails.orderId, order.id),
        eq(orderEmails.kind, "order_refunded"),
      ),
    );
  await queueOrderEmails(tx, order, [
    {
      kind: "order_refunded",
      key: `order_refunded:${(row?.count ?? 0) + 1}`,
      ...refund,
    },
  ]);
}

export type OrderEmailScope =
  | { stripeAccountId: string; sessionId: string }
  | { stripeAccountId: string; paymentIntentId: string }
  | { storeId: string; orderId: string };

function scopeFilter(scope: OrderEmailScope) {
  if ("orderId" in scope) {
    return and(eq(orders.id, scope.orderId), eq(orders.storeId, scope.storeId));
  }
  if ("sessionId" in scope) {
    return and(
      eq(orders.stripeAccountId, scope.stripeAccountId),
      eq(orders.stripeCheckoutSessionId, scope.sessionId),
    );
  }
  return and(
    eq(orders.stripeAccountId, scope.stripeAccountId),
    eq(orders.stripePaymentIntentId, scope.paymentIntentId),
  );
}

function isOpen() {
  return and(
    isNull(orderEmails.sentAt),
    isNull(orderEmails.skippedAt),
    isNull(orderEmails.failedAt),
  );
}

function isClaimable(now: Date) {
  return or(
    isNull(orderEmails.claimedAt),
    lt(orderEmails.claimedAt, new Date(now.getTime() - claimLeaseMs)),
  );
}

/** Lists the IDs of an order's emails that are not sent, skipped or failed, oldest first. */
export async function listUnsentOrderEmails(
  db: Database,
  scope: OrderEmailScope,
) {
  const rows = await db
    .select({ id: orderEmails.id })
    .from(orderEmails)
    .innerJoin(
      orders,
      and(
        eq(orders.id, orderEmails.orderId),
        eq(orders.storeId, orderEmails.storeId),
      ),
    )
    .where(and(scopeFilter(scope), isOpen()))
    .orderBy(asc(orderEmails.createdAt), asc(orderEmails.key));
  return rows.map((row) => row.id);
}

/** Lists the IDs of emails of any store that were queued before a time and are still open and unclaimed, oldest first, leaving out the given IDs. */
export async function listStaleOrderEmails(
  db: Database,
  queuedBefore: Date,
  options: { limit?: number; now?: Date; exclude?: string[] } = {},
) {
  const { limit = 50, now = new Date(), exclude = [] } = options;
  const rows = await db
    .select({ id: orderEmails.id })
    .from(orderEmails)
    .where(
      and(
        isOpen(),
        isClaimable(now),
        lt(orderEmails.createdAt, queuedBefore),
        exclude.length > 0 ? notInArray(orderEmails.id, exclude) : undefined,
      ),
    )
    .orderBy(asc(orderEmails.createdAt))
    .limit(limit);
  return rows.map((row) => row.id);
}

/** Claims an open order email for one sender and loads what it needs, returns "skipped" when it has no one to go to, which marks it skipped, or null when another sender holds it or it's done. */
export async function claimOrderEmail(
  db: Database,
  emailId: string,
  now = new Date(),
) {
  const [email] = await db
    .update(orderEmails)
    .set({ claimedAt: now })
    .where(and(eq(orderEmails.id, emailId), isOpen(), isClaimable(now)))
    .returning();
  if (!email) return null;

  const [store] = await db
    .select({
      id: stores.id,
      name: stores.name,
      slug: stores.slug,
      logo: stores.logo,
      accentColor: stores.accentColor,
      defaultLocale: stores.defaultLocale,
      verifiedDomain: storeVerifiedDomain,
      ownerEmail: users.email,
    })
    .from(stores)
    .leftJoin(users, and(eq(users.id, stores.ownerId), isNull(users.deletedAt)))
    .where(eq(stores.id, email.storeId));
  const order = await getStoreOrder(db, email.storeId, email.orderId);
  const [link] = await db
    .select({ statusToken: orders.statusToken })
    .from(orders)
    .where(
      and(eq(orders.id, email.orderId), eq(orders.storeId, email.storeId)),
    );

  const giftCard =
    email.kind === "gift_card" ? await getEmailGiftCard(db, email) : null;
  let recipient: { email: string; locale: string } | null = null;
  if (email.kind === "gift_card") {
    if (giftCard?.recipientEmail) {
      recipient = { email: giftCard.recipientEmail, locale: giftCard.locale };
    }
  } else if (ownerEmailKinds.has(email.kind)) {
    if (store?.ownerEmail) {
      recipient = { email: store.ownerEmail, locale: store.defaultLocale };
    }
  } else if (order?.email) {
    recipient = { email: order.email, locale: order.locale };
  }

  if (!store || !order || !link || !recipient) {
    await db
      .update(orderEmails)
      .set({ skippedAt: now })
      .where(eq(orderEmails.id, email.id));
    return "skipped" as const;
  }

  const { ownerEmail: _ownerEmail, ...brand } = store;
  return {
    id: email.id,
    kind: email.kind,
    amount: email.amount,
    refundedTotal: email.refundedTotal,
    recipient,
    store: brand,
    order: { ...order, statusToken: link.statusToken },
    giftCard,
  };
}

const giftCardKeyPrefix = "gift_card:";

async function getEmailGiftCard(
  db: Database,
  email: { key: string; orderId: string; storeId: string },
) {
  const id = email.key.startsWith(giftCardKeyPrefix)
    ? email.key.slice(giftCardKeyPrefix.length)
    : null;
  if (!id) return null;
  const [card] = await db
    .select({
      code: giftCards.code,
      amount: giftCards.initialAmount,
      currency: giftCards.currency,
      locale: giftCards.locale,
      recipientEmail: giftCards.recipientEmail,
      recipientName: giftCards.recipientName,
      senderName: giftCards.senderName,
      message: giftCards.message,
    })
    .from(giftCards)
    .where(
      and(
        sql`${giftCards.id}::text = ${id}`,
        eq(giftCards.orderId, email.orderId),
        eq(giftCards.storeId, email.storeId),
        isNotNull(giftCards.activatedAt),
      ),
    );
  return card ?? null;
}

export type ClaimedOrderEmail = Exclude<
  Awaited<ReturnType<typeof claimOrderEmail>>,
  "skipped" | null
>;

/** Marks a claimed order email sent. */
export async function markOrderEmailSent(db: Database, emailId: string) {
  await db
    .update(orderEmails)
    .set({ sentAt: sql`now()` })
    .where(eq(orderEmails.id, emailId));
}

/** Marks a claimed order email as not needed anymore, such as a low-stock alert after a restock. */
export async function markOrderEmailSkipped(db: Database, emailId: string) {
  await db
    .update(orderEmails)
    .set({ skippedAt: sql`now()` })
    .where(eq(orderEmails.id, emailId));
}

/** Marks a claimed order email as failed for good, keeping the reason. */
export async function markOrderEmailFailed(
  db: Database,
  emailId: string,
  error: string,
) {
  await db
    .update(orderEmails)
    .set({ failedAt: sql`now()`, error: error.slice(0, 1000) })
    .where(eq(orderEmails.id, emailId));
}

/** Marks the unclaimed emails still open from before a time as failed, so one that can never go out stops being retried. */
export async function failExpiredOrderEmails(
  db: Database,
  queuedBefore: Date,
  now = new Date(),
) {
  const rows = await db
    .update(orderEmails)
    .set({
      failedAt: now,
      error: sql`coalesce(${orderEmails.error}, 'Not sent in time')`,
    })
    .where(
      and(isOpen(), isClaimable(now), lt(orderEmails.createdAt, queuedBefore)),
    )
    .returning({ id: orderEmails.id });
  return rows.length;
}

/** Gives up the claim on an order email that failed to send, keeping the reason, so the next delivery tries it again. */
export async function releaseOrderEmail(
  db: Database,
  emailId: string,
  error: string | null = null,
) {
  await db
    .update(orderEmails)
    .set({ claimedAt: null, error: error?.slice(0, 1000) ?? null })
    .where(and(eq(orderEmails.id, emailId), isNull(orderEmails.sentAt)));
}
