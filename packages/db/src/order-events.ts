import { and, asc, eq, isNotNull, or } from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  type OrderEmailKind,
  orderEmails,
  type OrderEvent,
  orderEvents,
  orders,
  users,
} from "./schema/index.ts";
import { userDisplayName } from "./users.ts";

export const maxOrderNoteLength = 2000;

export type OrderTimelineEntry =
  | {
      type: "event";
      id: string;
      kind: OrderEvent["kind"];
      actor: OrderEvent["actor"];
      userName: string | null;
      body: string | null;
      time: Date;
    }
  | {
      type: "email";
      id: string;
      kind: OrderEmailKind;
      isSent: boolean;
      time: Date;
    };

/** Lists what happened to a store's order, oldest first: its events and notes with who made them, and each order email sent or given up on. */
export async function listOrderTimeline(
  db: Database,
  storeId: string,
  orderId: string,
): Promise<OrderTimelineEntry[]> {
  const [order, events, emails] = await Promise.all([
    db
      .select({
        status: orders.status,
        createdAt: orders.createdAt,
        updatedAt: orders.updatedAt,
        paidAt: orders.paidAt,
        shippedAt: orders.shippedAt,
        trackingNumber: orders.trackingNumber,
      })
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)))
      .then((rows) => rows[0]),
    db
      .select({
        id: orderEvents.id,
        kind: orderEvents.kind,
        actor: orderEvents.actor,
        userName: userDisplayName,
        body: orderEvents.body,
        time: orderEvents.createdAt,
      })
      .from(orderEvents)
      .leftJoin(users, eq(users.id, orderEvents.userId))
      .where(
        and(eq(orderEvents.orderId, orderId), eq(orderEvents.storeId, storeId)),
      )
      .orderBy(asc(orderEvents.createdAt)),
    db
      .select({
        id: orderEmails.id,
        kind: orderEmails.kind,
        sentAt: orderEmails.sentAt,
        failedAt: orderEmails.failedAt,
      })
      .from(orderEmails)
      .where(
        and(
          eq(orderEmails.orderId, orderId),
          eq(orderEmails.storeId, storeId),
          or(isNotNull(orderEmails.sentAt), isNotNull(orderEmails.failedAt)),
        ),
      ),
  ]);
  if (!order) return [];

  const timeline: OrderTimelineEntry[] = events.map((event) => ({
    type: "event",
    ...event,
  }));

  // Orders that changed between the migration and the deploy that records events have no event for it.
  const kinds = new Set(events.map((event) => event.kind));
  const missing = [
    { kind: "placed", actor: "buyer", time: order.createdAt, body: null },
    { kind: "paid", actor: "stripe", time: order.paidAt, body: null },
    {
      kind: "shipped",
      actor: "owner",
      time: order.shippedAt,
      body: order.trackingNumber,
    },
    {
      kind: "expired",
      actor: "stripe",
      time:
        order.status === "canceled" && !order.paidAt ? order.updatedAt : null,
      body: null,
    },
  ] as const;
  for (const entry of missing) {
    if (!entry.time || kinds.has(entry.kind)) continue;
    timeline.push({
      type: "event",
      id: entry.kind,
      kind: entry.kind,
      actor: entry.actor,
      userName: null,
      body: entry.body,
      time: entry.time,
    });
  }

  for (const email of emails) {
    const time = email.sentAt ?? email.failedAt;
    if (!time) continue;
    timeline.push({
      type: "email",
      id: email.id,
      kind: email.kind,
      isSent: email.sentAt !== null,
      time,
    });
  }

  return timeline.sort((a, b) => a.time.getTime() - b.time.getTime());
}

/** Adds an owner's private note to a store's order, or returns false when the store has no such order. */
export async function addOrderNote(
  db: Database,
  storeId: string,
  orderId: string,
  note: { userId: string; body: string },
) {
  const [order] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)));
  if (!order) return false;

  await db.insert(orderEvents).values({
    orderId,
    storeId,
    kind: "note",
    actor: "owner",
    userId: note.userId,
    body: note.body,
  });
  return true;
}
