import { and, asc, eq, isNull, ne, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { Database } from "./index.ts";

import {
  cartReminderOptOuts,
  orderItems,
  orders,
  stores,
  variants,
} from "./schema/index.ts";

export const maxLowStockThreshold = 10_000;

const heldItems = alias(orderItems, "held_items");
const heldOrders = alias(orders, "held_orders");

// Checkout takes stock when it starts, so unsold stock adds back what other unpaid checkouts hold. Only a sale or a stock edit changes it.
export function unsoldStock(
  db: Pick<Database, "select">,
  exceptOrderId: string | null = null,
): SQL<number> {
  const held = db
    .select({ quantity: sql`coalesce(sum(${heldItems.quantity}), 0)` })
    .from(heldItems)
    .innerJoin(
      heldOrders,
      and(
        eq(heldOrders.id, heldItems.orderId),
        eq(heldOrders.storeId, heldItems.storeId),
      ),
    )
    .where(
      and(
        eq(heldItems.variantId, variants.id),
        eq(heldItems.storeId, variants.storeId),
        eq(heldOrders.status, "pending"),
        exceptOrderId ? ne(heldOrders.id, exceptOrderId) : undefined,
      ),
    );
  return sql<number>`(${variants.inventory} + (${held}))`.mapWith(Number);
}

export interface StoreEmailAlerts {
  hasAbandonedCartReminders: boolean;
  lowStockThreshold: number | null;
}

/** Saves whether a store reminds buyers about abandoned carts and the stock level that emails its owner, for an owner's active store. */
export async function updateStoreEmailAlerts(
  db: Database,
  storeId: string,
  ownerId: string,
  alerts: StoreEmailAlerts,
) {
  const [updated] = await db
    .update(stores)
    .set(alerts)
    .where(
      and(
        eq(stores.id, storeId),
        eq(stores.ownerId, ownerId),
        isNull(stores.archivedAt),
      ),
    )
    .returning({ id: stores.id });
  return Boolean(updated);
}

/** Lists the variants in an order whose unsold stock is under the store's low-stock level, with what buyers can still buy. */
export async function listLowStockItems(
  db: Database,
  storeId: string,
  orderId: string,
) {
  return db
    .selectDistinctOn([variants.id], {
      variantId: variants.id,
      productName: orderItems.productName,
      variantName: orderItems.variantName,
      inventory: variants.inventory,
      threshold: stores.lowStockThreshold,
    })
    .from(orderItems)
    .innerJoin(
      variants,
      and(
        eq(variants.id, orderItems.variantId),
        eq(variants.storeId, orderItems.storeId),
      ),
    )
    .innerJoin(stores, eq(stores.id, orderItems.storeId))
    .where(
      and(
        eq(orderItems.orderId, orderId),
        eq(orderItems.storeId, storeId),
        sql`${unsoldStock(db)} < ${stores.lowStockThreshold}`,
      ),
    )
    .orderBy(asc(variants.id));
}

const statusTokenPattern = /^[0-9a-f]{64}$/;

/** Lists what was in a store's abandoned checkout, found by the order's status token, so a reminder can put it back in the cart. */
export async function listAbandonedCartLines(
  db: Database,
  storeId: string,
  statusToken: string,
) {
  if (!statusTokenPattern.test(statusToken)) return [];
  return db
    .select({ variantId: orderItems.variantId, quantity: orderItems.quantity })
    .from(orderItems)
    .innerJoin(
      orders,
      and(
        eq(orders.id, orderItems.orderId),
        eq(orders.storeId, orderItems.storeId),
      ),
    )
    .where(
      and(
        eq(orders.storeId, storeId),
        eq(orders.statusToken, statusToken),
        eq(orders.status, "canceled"),
      ),
    )
    .orderBy(asc(orderItems.id));
}

/** Whether an email unsubscribed from a store's cart reminders, ignoring case. */
export async function hasOptedOutOfCartReminders(
  db: Pick<Database, "select">,
  storeId: string,
  email: string,
) {
  const [row] = await db
    .select({ id: cartReminderOptOuts.id })
    .from(cartReminderOptOuts)
    .where(
      and(
        eq(cartReminderOptOuts.storeId, storeId),
        eq(cartReminderOptOuts.email, email.toLowerCase()),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/** Stops a store's later cart reminders to the email a reminder went to, found by its order's status token, and returns whether the token matched one. */
export async function optOutOfCartReminders(
  db: Database,
  storeId: string,
  statusToken: string,
) {
  if (!statusTokenPattern.test(statusToken)) return false;
  const [order] = await db
    .select({
      email: sql<string | null>`coalesce(${orders.cartEmail}, ${orders.email})`,
    })
    .from(orders)
    .where(
      and(eq(orders.storeId, storeId), eq(orders.statusToken, statusToken)),
    );
  if (!order?.email) return false;
  await db
    .insert(cartReminderOptOuts)
    .values({ storeId, email: order.email.toLowerCase() })
    .onConflictDoNothing({
      target: [cartReminderOptOuts.storeId, cartReminderOptOuts.email],
    });
  return true;
}
