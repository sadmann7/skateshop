import { and, eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, test } from "node:test";

import { cancelOrder, markOrderPaid, reserveOrder } from "./checkout.ts";
import { updateStoreSettings } from "./dashboard.ts";
import { orderEmails, orders, stores, variants } from "./schema/index.ts";
import {
  hasOptedOutOfCartReminders,
  listAbandonedCartLines,
  listLowStockItems,
  optOutOfCartReminders,
} from "./store-alerts.ts";
import { getStoreBySlug } from "./storefront.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

const account = "acct_alerts";
let storeId = "";
let ownerId = "";
let variantId = "";

before(async () => {
  const store = await getStoreBySlug(db, "kickflip");
  assert.ok(store);
  storeId = store.id;
  const [row] = await db
    .update(stores)
    .set({ stripeAccountId: account })
    .where(eq(stores.id, storeId))
    .returning({ ownerId: stores.ownerId });
  ownerId = row!.ownerId;
  const [variant] = await db
    .select({ id: variants.id })
    .from(variants)
    .where(eq(variants.storeId, storeId))
    .limit(1);
  variantId = variant!.id;
});

beforeEach(async () => {
  await db
    .update(orders)
    .set({ status: "canceled" })
    .where(and(eq(orders.storeId, storeId), eq(orders.status, "pending")));
  await db
    .update(variants)
    .set({ inventory: 10 })
    .where(eq(variants.id, variantId));
});

async function reserve(
  sessionId: string,
  quantity: number,
  cart: { email: string; hasConsent: boolean } | null = null,
) {
  const id = randomUUID();
  await reserveOrder(db, {
    cartEmail: cart?.email ?? null,
    cartReminderConsentAt: cart?.hasConsent ? new Date() : null,
    id,
    storeId,
    stripeAccountId: account,
    stripeCheckoutSessionId: sessionId,
    locale: "en",
    currency: "usd",
    items: [
      {
        variantId,
        productName: "Classic Deck",
        variantName: "8.0",
        unitPrice: 6000,
        quantity,
      },
    ],
  });
  return id;
}

async function pay(sessionId: string, email = "buyer@example.com") {
  await markOrderPaid(db, account, {
    sessionId,
    email,
    total: 6000,
    stripePaymentIntentId: `pi_${sessionId}`,
    shippingAddress: null,
    shippingTotal: 0,
    shippingRateName: null,
    discount: null,
    taxTotal: 0,
  });
}

async function statusToken(orderId: string) {
  const [order] = await db
    .select({ statusToken: orders.statusToken })
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)));
  return order!.statusToken;
}

async function emailKinds(orderId: string) {
  const rows = await db
    .select({ kind: orderEmails.kind })
    .from(orderEmails)
    .where(eq(orderEmails.orderId, orderId));
  return rows.map((row) => row.kind).sort();
}

async function setAlerts(alerts: {
  hasAbandonedCartReminders?: boolean;
  lowStockThreshold?: number | null;
}) {
  const store = await getStoreBySlug(db, "kickflip");
  assert.ok(store);
  const result = await updateStoreSettings(db, storeId, ownerId, {
    name: store.name,
    description: store.description,
    locales: store.locales,
    defaultLocale: store.defaultLocale,
    emailAlerts: {
      hasAbandonedCartReminders: alerts.hasAbandonedCartReminders ?? false,
      lowStockThreshold: alerts.lowStockThreshold ?? null,
    },
  });
  assert.ok(result.store);
}

describe("low stock emails", () => {
  test("emails the owner when a sale takes a variant under their level", async () => {
    await setAlerts({ lowStockThreshold: 5 });
    const orderId = await reserve("cs_low_cross", 6);
    await pay("cs_low_cross");
    assert.deepEqual(await emailKinds(orderId), [
      "low_stock",
      "new_order",
      "order_confirmation",
    ]);
    assert.deepEqual(
      (await listLowStockItems(db, storeId, orderId)).map((item) => [
        item.inventory,
        item.threshold,
      ]),
      [[4, 5]],
    );
  });

  test("still emails once when another checkout holds the same stock", async () => {
    await setAlerts({ lowStockThreshold: 9 });
    const firstId = await reserve("cs_low_held_first", 1);
    const secondId = await reserve("cs_low_held_second", 1);
    await reserve("cs_low_held_open", 1);
    await pay("cs_low_held_first");
    await pay("cs_low_held_second");
    assert.deepEqual(await emailKinds(firstId), [
      "new_order",
      "order_confirmation",
    ]);
    assert.deepEqual(await emailKinds(secondId), [
      "low_stock",
      "new_order",
      "order_confirmation",
    ]);
    assert.deepEqual(
      (await listLowStockItems(db, storeId, secondId)).map((item) => [
        item.inventory,
        item.threshold,
      ]),
      [[7, 9]],
    );
  });

  test("stays quiet when the variant was already under the level", async () => {
    await setAlerts({ lowStockThreshold: 5 });
    await db
      .update(variants)
      .set({ inventory: 3 })
      .where(eq(variants.id, variantId));
    const orderId = await reserve("cs_low_already", 1);
    await pay("cs_low_already");
    assert.deepEqual(await emailKinds(orderId), [
      "new_order",
      "order_confirmation",
    ]);
  });

  test("stays quiet without a level or above it", async () => {
    await setAlerts({ lowStockThreshold: null });
    const offId = await reserve("cs_low_off", 6);
    await pay("cs_low_off");
    assert.deepEqual(await emailKinds(offId), [
      "new_order",
      "order_confirmation",
    ]);

    await setAlerts({ lowStockThreshold: 2 });
    const aboveId = await reserve("cs_low_above", 1);
    await pay("cs_low_above");
    assert.deepEqual(await emailKinds(aboveId), [
      "new_order",
      "order_confirmation",
    ]);
  });
});

function consented(email: string) {
  return { email, hasConsent: true };
}

describe("abandoned cart reminders", () => {
  const remind = { canRemind: true };

  test("queues one reminder to the email a buyer gave with consent on the cart page", async () => {
    await setAlerts({ hasAbandonedCartReminders: true });
    const orderId = await reserve(
      "cs_abandoned",
      1,
      consented("late@example.com"),
    );
    assert.equal(await cancelOrder(db, account, "cs_abandoned", remind), true);
    assert.equal(await cancelOrder(db, account, "cs_abandoned", remind), false);
    assert.deepEqual(await emailKinds(orderId), ["abandoned_cart"]);
    const [order] = await db
      .select({ email: orders.email, status: orders.status })
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)));
    assert.deepEqual(order, { email: "late@example.com", status: "canceled" });
  });

  test("sends nothing without consent, with the store's reminders off, or for a replaced session", async () => {
    await setAlerts({ hasAbandonedCartReminders: true });
    const unticked = await reserve("cs_abandoned_unticked", 1, {
      email: "late@example.com",
      hasConsent: false,
    });
    await cancelOrder(db, account, "cs_abandoned_unticked", remind);
    assert.deepEqual(await emailKinds(unticked), []);

    const anonymous = await reserve("cs_abandoned_anonymous", 1);
    await cancelOrder(db, account, "cs_abandoned_anonymous", remind);
    assert.deepEqual(await emailKinds(anonymous), []);

    const replaced = await reserve(
      "cs_abandoned_replaced",
      1,
      consented("late@example.com"),
    );
    await cancelOrder(db, account, "cs_abandoned_replaced");
    assert.deepEqual(await emailKinds(replaced), []);

    await setAlerts({ hasAbandonedCartReminders: false });
    const off = await reserve(
      "cs_abandoned_off",
      1,
      consented("late@example.com"),
    );
    await cancelOrder(db, account, "cs_abandoned_off", remind);
    assert.deepEqual(await emailKinds(off), []);
  });

  test("keeps no consent time without an email", async () => {
    const orderId = randomUUID();
    await reserveOrder(db, {
      id: orderId,
      storeId,
      stripeAccountId: account,
      stripeCheckoutSessionId: "cs_consent_without_email",
      locale: "en",
      currency: "usd",
      items: [
        {
          variantId,
          productName: "Classic Deck",
          variantName: "8.0",
          unitPrice: 6000,
          quantity: 1,
        },
      ],
      cartEmail: null,
      cartReminderConsentAt: new Date(),
    });
    const [order] = await db
      .select({ consentAt: orders.cartReminderConsentAt })
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)));
    assert.deepEqual(order, { consentAt: null });
  });

  test("skips buyers who paid on another checkout started earlier", async () => {
    await setAlerts({ hasAbandonedCartReminders: true });
    await reserve("cs_paid_earlier", 1);
    const abandonedId = await reserve(
      "cs_abandoned_later",
      1,
      consented("laptop@example.com"),
    );
    await pay("cs_paid_earlier", "laptop@example.com");
    await cancelOrder(db, account, "cs_abandoned_later", remind);
    assert.deepEqual(await emailKinds(abandonedId), []);
  });

  test("skips buyers who paid for a later order", async () => {
    await setAlerts({ hasAbandonedCartReminders: true });
    const abandonedId = await reserve(
      "cs_abandoned_first",
      1,
      consented("returning@example.com"),
    );
    await reserve("cs_bought_after", 1);
    await pay("cs_bought_after", "Returning@Example.com");
    await cancelOrder(db, account, "cs_abandoned_first", remind);
    assert.deepEqual(await emailKinds(abandonedId), []);
  });

  test("stops later reminders to an email that unsubscribed, at that store only", async () => {
    await setAlerts({ hasAbandonedCartReminders: true });
    const firstId = await reserve(
      "cs_unsubscribe_first",
      1,
      consented("Quit@Example.com"),
    );
    await cancelOrder(db, account, "cs_unsubscribe_first", remind);
    assert.deepEqual(await emailKinds(firstId), ["abandoned_cart"]);

    const token = await statusToken(firstId);
    assert.equal(await optOutOfCartReminders(db, storeId, token), true);
    assert.equal(await optOutOfCartReminders(db, storeId, token), true);
    assert.equal(
      await optOutOfCartReminders(db, storeId, "0".repeat(64)),
      false,
    );
    assert.equal(await optOutOfCartReminders(db, storeId, "nope"), false);
    assert.equal(
      await hasOptedOutOfCartReminders(db, randomUUID(), "quit@example.com"),
      false,
    );

    const laterId = await reserve(
      "cs_unsubscribe_later",
      1,
      consented("quit@example.com"),
    );
    await cancelOrder(db, account, "cs_unsubscribe_later", remind);
    assert.deepEqual(await emailKinds(laterId), []);
  });

  test("unsubscribes a reminder queued before the cart page asked for the email", async () => {
    const orderId = await reserve("cs_unsubscribe_legacy", 1);
    await db
      .update(orders)
      .set({ email: "Legacy@Example.com" })
      .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)));
    assert.equal(
      await optOutOfCartReminders(db, storeId, await statusToken(orderId)),
      true,
    );
    assert.equal(
      await hasOptedOutOfCartReminders(db, storeId, "legacy@example.com"),
      true,
    );
  });

  test("puts an abandoned checkout back in the cart, but not a paid one", async () => {
    const abandonedId = await reserve("cs_restore", 2);
    await cancelOrder(db, account, "cs_restore");
    assert.deepEqual(
      await listAbandonedCartLines(db, storeId, await statusToken(abandonedId)),
      [{ variantId, quantity: 2 }],
    );

    const paidId = await reserve("cs_restore_paid", 1);
    await pay("cs_restore_paid");
    assert.deepEqual(
      await listAbandonedCartLines(db, storeId, await statusToken(paidId)),
      [],
    );
    assert.deepEqual(await listAbandonedCartLines(db, storeId, "nope"), []);
  });
});
