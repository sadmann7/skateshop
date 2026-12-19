import { and, eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test, type TestContext } from "node:test";

import {
  cancelOrder,
  getCheckoutStore,
  getOrderBySession,
  listCheckoutVariants,
  listPendingCheckouts,
  listPendingHold,
  markOrderPaid,
  markOrderShipped,
  reserveOrder,
  syncOrderRefund,
} from "./checkout.ts";
import {
  orderEmails,
  orderRefunds,
  orders,
  products,
  stores,
  variants,
  variantTranslations,
} from "./schema/index.ts";
import { getStoreBySlug } from "./storefront.ts";
import { createTestDb } from "./testing.ts";
import {
  createWebhookEndpoint,
  deleteWebhookEndpoint,
  listWebhookDeliveries,
} from "./webhooks.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

async function storeBySlug(slug: string) {
  const store = await getStoreBySlug(db, slug);
  assert.ok(store);
  return store;
}

async function storeVariants(storeId: string) {
  return db
    .select({
      id: variants.id,
      productId: variants.productId,
      inventory: variants.inventory,
    })
    .from(variants)
    .where(eq(variants.storeId, storeId))
    .orderBy(variants.inventory);
}

async function inventoryOf(variantId: string) {
  const [row] = await db
    .select({ inventory: variants.inventory })
    .from(variants)
    .where(eq(variants.id, variantId));
  return row?.inventory;
}

function item(variantId: string, quantity: number, unitPrice = 6000) {
  return {
    variantId,
    productName: "Classic Deck",
    variantName: "8.0",
    unitPrice,
    quantity,
  };
}

async function reserve(
  storeId: string,
  sessionId: string,
  items: ReturnType<typeof item>[],
) {
  return reserveOrder(db, {
    id: randomUUID(),
    storeId,
    stripeAccountId: "acct_kickflip",
    stripeCheckoutSessionId: sessionId,
    locale: "en",
    currency: "usd",
    items,
  });
}

const payment = (sessionId: string) => ({
  sessionId,
  email: "buyer@example.com",
  total: 6000,
  stripePaymentIntentId: `pi_${sessionId}`,
  shippingAddress: null,
  shippingTotal: 0,
  shippingRateName: null,
  discount: null,
  taxTotal: 0,
});

before(async () => {
  await db
    .update(stores)
    .set({ stripeAccountId: "acct_kickflip" })
    .where(eq(stores.slug, "kickflip"));
  await db
    .update(stores)
    .set({ stripeAccountId: "acct_rayo" })
    .where(eq(stores.slug, "rayo"));
});

describe("listCheckoutVariants", () => {
  test("names each variant in the requested locale, falling back to the default", async () => {
    const store = await storeBySlug("kickflip");
    const [first, second] = await storeVariants(store.id);
    assert.ok(first && second);
    const ids = [second.id, first.id];

    const english = await listCheckoutVariants(db, store, "en", ids);
    const spanish = await listCheckoutVariants(db, store, "es", ids);
    const french = await listCheckoutVariants(db, store, "fr", ids);
    assert.deepEqual(
      english.map((variant) => variant.id),
      ids,
    );
    assert.equal(spanish.length, 2);
    assert.notEqual(spanish[0]?.productName, english[0]?.productName);
    assert.notEqual(spanish[0]?.productSlug, english[0]?.productSlug);
    assert.equal(french[0]?.productName, english[0]?.productName);
  });

  test("names a variant in the requested locale when it has a translation", async (t) => {
    const store = await storeBySlug("kickflip");
    const [variant] = await storeVariants(store.id);
    assert.ok(variant);
    await db.insert(variantTranslations).values({
      variantId: variant.id,
      storeId: store.id,
      locale: "es",
      name: "Rojo",
    });
    t.after(() =>
      db
        .delete(variantTranslations)
        .where(eq(variantTranslations.variantId, variant.id)),
    );

    const [spanish] = await listCheckoutVariants(db, store, "es", [variant.id]);
    const [english] = await listCheckoutVariants(db, store, "en", [variant.id]);
    assert.equal(spanish?.variantName, "Rojo");
    assert.notEqual(english?.variantName, "Rojo");
  });

  test("leaves out another store's variant and a draft product's", async () => {
    const kickflip = await storeBySlug("kickflip");
    const rayo = await storeBySlug("rayo");
    const [kickflipVariant] = await storeVariants(kickflip.id);
    const [rayoVariant] = await storeVariants(rayo.id);
    assert.ok(kickflipVariant && rayoVariant);

    const mixed = await listCheckoutVariants(db, kickflip, "en", [
      rayoVariant.id,
      kickflipVariant.id,
    ]);
    assert.deepEqual(
      mixed.map((variant) => variant.id),
      [kickflipVariant.id],
    );

    await db
      .update(products)
      .set({ status: "draft" })
      .where(eq(products.id, rayoVariant.productId));
    assert.deepEqual(
      await listCheckoutVariants(db, rayo, "en", [rayoVariant.id]),
      [],
    );
    await db
      .update(products)
      .set({ status: "active" })
      .where(eq(products.id, rayoVariant.productId));
  });
});

describe("reserveOrder", () => {
  test("holds stock and records a pending order", async () => {
    const store = await storeBySlug("kickflip");
    const variant = (await storeVariants(store.id)).at(-1);
    assert.ok(variant);

    assert.equal(
      await reserve(store.id, "cs_hold", [item(variant.id, 2)]),
      true,
    );
    assert.equal(await inventoryOf(variant.id), variant.inventory - 2);

    const order = await getOrderBySession(db, store.id, "cs_hold");
    assert.equal(order?.status, "pending");
    assert.equal(order?.total, 12000);
    assert.equal(order?.items.length, 1);
  });

  test("holds nothing when any item is short", async () => {
    const store = await storeBySlug("kickflip");
    const stock = await storeVariants(store.id);
    const soldOut = stock.find((variant) => variant.inventory === 0);
    const inStock = stock.at(-1);
    assert.ok(soldOut && inStock);

    assert.equal(
      await reserve(store.id, "cs_short", [
        item(inStock.id, 1),
        item(soldOut.id, 1),
      ]),
      false,
    );
    assert.equal(await inventoryOf(inStock.id), inStock.inventory);
    assert.equal(await getOrderBySession(db, store.id, "cs_short"), undefined);
  });

  test("holds nothing past the store's limit per item", async () => {
    const store = await storeBySlug("kickflip");
    const variant = (await storeVariants(store.id)).at(-1);
    assert.ok(variant && variant.inventory > store.lineQuantityLimit);
    const overLimit = store.lineQuantityLimit + 1;

    assert.equal(
      await reserve(store.id, "cs_hoard", [item(variant.id, overLimit)]),
      false,
    );
    assert.equal(
      await reserve(store.id, "cs_hoard_split", [
        item(variant.id, store.lineQuantityLimit),
        item(variant.id, 1),
      ]),
      false,
    );
    assert.equal(await inventoryOf(variant.id), variant.inventory);
    assert.equal(await getOrderBySession(db, store.id, "cs_hoard"), undefined);

    assert.equal(
      await reserve(store.id, "cs_at_limit", [
        item(variant.id, store.lineQuantityLimit),
      ]),
      true,
    );
    assert.equal(
      await inventoryOf(variant.id),
      variant.inventory - store.lineQuantityLimit,
    );
    await cancelOrder(db, "acct_kickflip", "cs_at_limit");
  });

  test("holds several variants in one order", async () => {
    const store = await storeBySlug("kickflip");
    const [, first, second] = (await storeVariants(store.id)).filter(
      (variant) => variant.inventory >= 2,
    );
    assert.ok(first && second);

    assert.equal(
      await reserve(store.id, "cs_cart", [
        item(second.id, 2),
        item(first.id, 1),
      ]),
      true,
    );
    assert.equal(await inventoryOf(first.id), first.inventory - 1);
    assert.equal(await inventoryOf(second.id), second.inventory - 2);
    const order = await getOrderBySession(db, store.id, "cs_cart");
    assert.equal(order?.items.length, 2);
    assert.equal(order?.total, 18000);

    assert.equal(await cancelOrder(db, "acct_kickflip", "cs_cart"), true);
    assert.equal(await cancelOrder(db, "acct_kickflip", "cs_cart"), false);
    assert.equal(await inventoryOf(first.id), first.inventory);
    assert.equal(await inventoryOf(second.id), second.inventory);
  });

  test("lets only one of two checkouts take the last unit", async () => {
    const store = await storeBySlug("kickflip");
    const variant = (await storeVariants(store.id)).find(
      (candidate) => candidate.inventory > 0,
    );
    assert.ok(variant);
    const stock = variant.inventory;

    const results = await Promise.all([
      reserve(store.id, "cs_race_a", [item(variant.id, stock)]),
      reserve(store.id, "cs_race_b", [item(variant.id, stock)]),
    ]);
    assert.equal(results.filter(Boolean).length, 1);
    assert.equal(await inventoryOf(variant.id), 0);

    const winner = results[0] ? "cs_race_a" : "cs_race_b";
    await cancelOrder(db, "acct_kickflip", winner);
    assert.equal(await inventoryOf(variant.id), stock);
  });

  test("won't hold another store's stock", async () => {
    const kickflip = await storeBySlug("kickflip");
    const rayo = await storeBySlug("rayo");
    const rayoVariant = (await storeVariants(rayo.id)).at(-1);
    assert.ok(rayoVariant);

    assert.equal(
      await reserve(kickflip.id, "cs_cross", [item(rayoVariant.id, 1)]),
      false,
    );
    assert.equal(await inventoryOf(rayoVariant.id), rayoVariant.inventory);
  });
});

describe("markOrderPaid", () => {
  test("pays the order once, and only for the store's own account", async () => {
    const store = await storeBySlug("kickflip");
    const variant = (await storeVariants(store.id)).at(-1);
    assert.ok(variant);
    await reserve(store.id, "cs_pay", [item(variant.id, 1)]);

    assert.equal(
      await markOrderPaid(db, "acct_rayo", payment("cs_pay")),
      false,
    );
    assert.equal(
      await markOrderPaid(db, "acct_kickflip", payment("cs_pay")),
      true,
    );
    assert.equal(
      await markOrderPaid(db, "acct_kickflip", payment("cs_pay")),
      false,
    );

    const order = await getOrderBySession(db, store.id, "cs_pay");
    assert.equal(order?.status, "paid");
    assert.equal(order?.email, "buyer@example.com");
    assert.equal(order?.taxTotal, 0);
  });

  test("records the tax Stripe charged", async () => {
    const store = await storeBySlug("kickflip");
    const variant = (await storeVariants(store.id)).at(-1);
    assert.ok(variant);
    await reserve(store.id, "cs_taxed", [item(variant.id, 1)]);

    assert.ok(
      await markOrderPaid(db, "acct_kickflip", {
        ...payment("cs_taxed"),
        total: 6525,
        taxTotal: 525,
      }),
    );
    const order = await getOrderBySession(db, store.id, "cs_taxed");
    assert.equal(order?.taxTotal, 525);
    assert.equal(order?.total, 6525);
  });
});

describe("cancelOrder", () => {
  test("puts the stock back once", async () => {
    const store = await storeBySlug("kickflip");
    const variant = (await storeVariants(store.id)).at(-1);
    assert.ok(variant);
    const before = await inventoryOf(variant.id);
    assert.ok(before !== undefined);
    await reserve(store.id, "cs_expire", [item(variant.id, 3)]);

    assert.equal(await cancelOrder(db, "acct_rayo", "cs_expire"), false);
    assert.equal(await cancelOrder(db, "acct_kickflip", "cs_expire"), true);
    assert.equal(await cancelOrder(db, "acct_kickflip", "cs_expire"), false);
    assert.equal(await inventoryOf(variant.id), before);
  });

  test("leaves a paid order and its stock alone", async () => {
    const store = await storeBySlug("kickflip");
    const variant = (await storeVariants(store.id)).at(-1);
    assert.ok(variant);
    await reserve(store.id, "cs_paid_then_expired", [item(variant.id, 1)]);
    await markOrderPaid(db, "acct_kickflip", payment("cs_paid_then_expired"));
    const held = await inventoryOf(variant.id);

    assert.equal(
      await cancelOrder(db, "acct_kickflip", "cs_paid_then_expired"),
      false,
    );
    assert.equal(await inventoryOf(variant.id), held);
    const [order] = await db
      .select({ status: orders.status })
      .from(orders)
      .where(eq(orders.stripeCheckoutSessionId, "cs_paid_then_expired"));
    assert.equal(order?.status, "paid");
  });
});

describe("listPendingHold", () => {
  test("lists only a pending order's stock, in its own store", async () => {
    const kickflip = await storeBySlug("kickflip");
    const rayo = await storeBySlug("rayo");
    const variant = (await storeVariants(kickflip.id)).at(-1);
    assert.ok(variant);
    await reserve(kickflip.id, "cs_held", [item(variant.id, 2)]);
    const order = await getOrderBySession(db, kickflip.id, "cs_held");
    assert.ok(order);
    const checkout = { orderId: order.id, sessionId: "cs_held" };

    assert.deepEqual(await listPendingHold(db, kickflip.id, checkout), [
      { variantId: variant.id, quantity: 2 },
    ]);
    assert.deepEqual(await listPendingHold(db, rayo.id, checkout), []);
    assert.deepEqual(
      await listPendingHold(db, kickflip.id, {
        orderId: randomUUID(),
        sessionId: "cs_held",
      }),
      [],
    );

    await markOrderPaid(db, "acct_kickflip", payment("cs_held"));
    assert.deepEqual(await listPendingHold(db, kickflip.id, checkout), []);
  });
});

describe("an order after the store's account is replaced", () => {
  test("still settles on the account its session was created on", async () => {
    const store = await storeBySlug("kickflip");
    const variant = (await storeVariants(store.id)).at(-1);
    assert.ok(variant);
    const before = await inventoryOf(variant.id);
    await reserve(store.id, "cs_old_account", [item(variant.id, 1)]);
    await db
      .update(stores)
      .set({ stripeAccountId: "acct_kickflip_new" })
      .where(eq(stores.id, store.id));

    assert.equal(
      await cancelOrder(db, "acct_kickflip_new", "cs_old_account"),
      false,
    );
    assert.equal(
      await cancelOrder(db, "acct_kickflip", "cs_old_account"),
      true,
    );
    assert.equal(await inventoryOf(variant.id), before);
  });
});

describe("listPendingCheckouts", () => {
  test("lists only one store's pending sessions", async () => {
    const kickflip = await storeBySlug("kickflip");
    const rayo = await storeBySlug("rayo");
    const kickflipVariant = (await storeVariants(kickflip.id)).at(-1);
    const rayoVariant = (await storeVariants(rayo.id)).at(-1);
    assert.ok(kickflipVariant && rayoVariant);
    await reserve(kickflip.id, "cs_open", [item(kickflipVariant.id, 1)]);
    await reserve(kickflip.id, "cs_open_paid", [item(kickflipVariant.id, 1)]);
    await markOrderPaid(db, "acct_kickflip", payment("cs_open_paid"));
    await reserve(rayo.id, "cs_open_rayo", [item(rayoVariant.id, 1)]);

    const sessions = (await listPendingCheckouts(db, kickflip.id)).map(
      (checkout) => checkout.sessionId,
    );
    assert.ok(sessions.includes("cs_open"));
    assert.ok(!sessions.includes("cs_open_paid"));
    assert.ok(!sessions.includes("cs_open_rayo"));
    assert.deepEqual(
      (await listPendingCheckouts(db, kickflip.id)).find(
        (checkout) => checkout.sessionId === "cs_open",
      ),
      { stripeAccountId: "acct_kickflip", sessionId: "cs_open" },
    );
  });
});

describe("archived store checkout", () => {
  test("blocks new checkout lookups once a store is archived", async (t) => {
    const store = await storeBySlug("rayo");
    await db
      .update(stores)
      .set({ archivedAt: new Date() })
      .where(eq(stores.id, store.id));
    t.after(async () => {
      await db
        .update(stores)
        .set({ archivedAt: null })
        .where(eq(stores.id, store.id));
    });

    assert.equal(await getCheckoutStore(db, store.id), undefined);
  });

  test("refuses to reserve stock once a store is archived", async (t) => {
    const store = await storeBySlug("rayo");
    const variant = (await storeVariants(store.id)).at(-1);
    assert.ok(variant);
    const before = await inventoryOf(variant.id);
    await db
      .update(stores)
      .set({ archivedAt: new Date() })
      .where(eq(stores.id, store.id));
    t.after(async () => {
      await db
        .update(stores)
        .set({ archivedAt: null })
        .where(eq(stores.id, store.id));
    });

    assert.equal(
      await reserve(store.id, "cs_after_archive", [item(variant.id, 1)]),
      false,
    );
    assert.equal(await inventoryOf(variant.id), before);
    assert.ok(
      !(await listPendingCheckouts(db, store.id)).some(
        (checkout) => checkout.sessionId === "cs_after_archive",
      ),
    );
  });

  test("falls back to any saved translation when the default locale has none", async () => {
    const store = await storeBySlug("kickflip");
    const [variant] = await storeVariants(store.id);
    assert.ok(variant);

    const [loaded] = await listCheckoutVariants(
      db,
      { id: store.id, defaultLocale: "de" },
      "de",
      [variant.id],
    );
    assert.ok(loaded);
    assert.equal(loaded.id, variant.id);
  });
});

async function paidOrder(
  sessionId: string,
  quantity: number,
  unitPrice = 6000,
) {
  const store = await storeBySlug("kickflip");
  const variant = (await storeVariants(store.id)).at(-1);
  assert.ok(variant);
  await reserve(store.id, sessionId, [item(variant.id, quantity, unitPrice)]);
  await markOrderPaid(db, "acct_kickflip", {
    ...payment(sessionId),
    total: unitPrice * quantity,
  });
  const order = await getOrderBySession(db, store.id, sessionId);
  assert.ok(order);
  return { store, variant, order, paymentIntentId: `pi_${sessionId}` };
}

async function orderRow(id: string) {
  const [row] = await db
    .select({
      status: orders.status,
      total: orders.total,
      refundedAmount: orders.refundedAmount,
      refundedAt: orders.refundedAt,
      trackingNumber: orders.trackingNumber,
      shippedAt: orders.shippedAt,
    })
    .from(orders)
    .where(eq(orders.id, id));
  assert.ok(row);
  return row;
}

describe("markOrderShipped", () => {
  test("ships a paid order of the store once, keeping the first ship date", async () => {
    const { store, order } = await paidOrder("cs_ship", 1);
    const rayo = await storeBySlug("rayo");

    assert.equal(
      await markOrderShipped(db, rayo.id, order.id, null, "user_test"),
      false,
    );
    assert.equal(
      await markOrderShipped(db, store.id, order.id, null, "user_test"),
      true,
    );
    const shipped = await orderRow(order.id);
    assert.equal(shipped.status, "fulfilled");
    assert.equal(shipped.trackingNumber, null);

    assert.equal(
      await markOrderShipped(
        db,
        store.id,
        order.id,
        "1Z999AA10123456784",
        "user_test",
      ),
      true,
    );
    const tracked = await orderRow(order.id);
    assert.equal(tracked.trackingNumber, "1Z999AA10123456784");
    assert.deepEqual(tracked.shippedAt, shipped.shippedAt);
  });

  test("leaves an order shipped in the meantime alone when only unshipped orders may change", async () => {
    const { store, order } = await paidOrder("cs_ship_only_unshipped", 1);

    assert.equal(
      await markOrderShipped(db, store.id, order.id, "1Z1", "user_test"),
      true,
    );
    assert.equal(
      await markOrderShipped(db, store.id, order.id, null, "user_test", {
        onlyUnshipped: true,
      }),
      false,
    );
    assert.equal((await orderRow(order.id)).trackingNumber, "1Z1");
  });

  test("won't ship an order that isn't paid", async () => {
    const store = await storeBySlug("kickflip");
    const variant = (await storeVariants(store.id)).at(-1);
    assert.ok(variant);
    await reserve(store.id, "cs_ship_pending", [item(variant.id, 1)]);
    const order = await getOrderBySession(db, store.id, "cs_ship_pending");
    assert.ok(order);

    assert.equal(
      await markOrderShipped(db, store.id, order.id, null, "user_test"),
      false,
    );
    await cancelOrder(db, "acct_kickflip", "cs_ship_pending");
    assert.equal(
      await markOrderShipped(db, store.id, order.id, null, "user_test"),
      false,
    );
  });
});

async function paidOrderWithWebhook(t: TestContext, sessionId: string) {
  const { store, order, paymentIntentId } = await paidOrder(sessionId, 2, 5000);
  const endpoint = await createWebhookEndpoint(db, store.id, {
    url: "https://example.com/refunds",
    description: null,
    events: ["order.refunded"],
  });
  assert.ok("id" in endpoint);
  const endpointId = endpoint.id;
  t.after(async () => {
    await deleteWebhookEndpoint(db, store.id, endpointId);
  });

  async function notifications() {
    const emails = await db
      .select({
        amount: orderEmails.amount,
        refundedTotal: orderEmails.refundedTotal,
      })
      .from(orderEmails)
      .where(
        and(
          eq(orderEmails.orderId, order.id),
          eq(orderEmails.kind, "order_refunded"),
        ),
      );
    const deliveries = await listWebhookDeliveries(db, store.id, endpointId);
    return {
      emails,
      webhooks: deliveries.map(({ payload }) => payload.data),
    };
  }

  return { order, paymentIntentId, notifications };
}

describe("syncOrderRefund", () => {
  test("ignores a stale partial refund total without notifying again on replay", async (t) => {
    const { order, paymentIntentId, notifications } =
      await paidOrderWithWebhook(t, "cs_stale_partial");
    const refund = { amount: 3000, status: "succeeded", orderRefundId: null };
    const latest = {
      paymentIntentId,
      amount: order.total,
      amountRefunded: 6000,
      isFullyRefunded: false,
      refunds: [
        { ...refund, id: "re_1" },
        { ...refund, id: "re_2" },
      ],
    };

    await syncOrderRefund(db, "acct_kickflip", latest);
    await syncOrderRefund(db, "acct_kickflip", {
      ...latest,
      amountRefunded: 3000,
    });
    const afterStale = await orderRow(order.id);
    await syncOrderRefund(db, "acct_kickflip", latest);

    assert.deepEqual(
      { refundedAmount: afterStale.refundedAmount, ...(await notifications()) },
      {
        refundedAmount: 6000,
        emails: [{ amount: 6000, refundedTotal: 6000 }],
        webhooks: [
          {
            object: {
              object: "order",
              id: order.id,
              amount: 6000,
              refunded_amount: 6000,
            },
          },
        ],
      },
    );
    assert.equal((await orderRow(order.id)).refundedAmount, 6000);
  });

  test("records a pending refund newer than the charge without going below zero", async (t) => {
    const { order, paymentIntentId, notifications } =
      await paidOrderWithWebhook(t, "cs_pending_ahead");
    const result = await syncOrderRefund(db, "acct_kickflip", {
      paymentIntentId,
      amount: order.total,
      amountRefunded: 0,
      isFullyRefunded: false,
      refunds: [
        {
          id: "re_pending",
          amount: 3000,
          status: "pending",
          orderRefundId: null,
        },
      ],
    });

    assert.equal(result, "partial");
    assert.equal((await orderRow(order.id)).refundedAmount, 0);
    const refunds = await db
      .select({ status: orderRefunds.status, amount: orderRefunds.amount })
      .from(orderRefunds)
      .where(eq(orderRefunds.orderId, order.id));
    assert.deepEqual(refunds, [{ status: "pending", amount: 3000 }]);
    assert.deepEqual(await notifications(), { emails: [], webhooks: [] });
  });

  test("records a partial refund without touching status or stock", async () => {
    const { variant, order, paymentIntentId } = await paidOrder(
      "cs_partial",
      2,
    );
    const stock = await inventoryOf(variant.id);
    const partial = {
      paymentIntentId,
      amount: 12000,
      amountRefunded: 3000,
      isFullyRefunded: false,
      refunds: [],
    };

    assert.equal(
      await syncOrderRefund(db, "acct_kickflip", partial),
      "partial",
    );
    assert.equal(
      await syncOrderRefund(db, "acct_kickflip", partial),
      "partial",
    );
    const row = await orderRow(order.id);
    assert.equal(row.status, "paid");
    assert.equal(row.refundedAmount, 3000);
    assert.equal(await inventoryOf(variant.id), stock);
  });

  test("marks a full refund once and puts the stock back once, even after a partial one", async () => {
    const { variant, order, paymentIntentId } = await paidOrder("cs_full", 2);
    const stock = await inventoryOf(variant.id);
    assert.ok(stock !== undefined);
    const charge = { paymentIntentId, amount: 12000 };

    await syncOrderRefund(db, "acct_kickflip", {
      ...charge,
      amountRefunded: 6000,
      isFullyRefunded: false,
      refunds: [],
    });
    const full = {
      ...charge,
      amountRefunded: 12000,
      isFullyRefunded: true,
      refunds: [],
    };
    assert.equal(await syncOrderRefund(db, "acct_kickflip", full), "refunded");
    assert.equal(await syncOrderRefund(db, "acct_kickflip", full), "refunded");
    assert.equal(
      await syncOrderRefund(db, "acct_kickflip", {
        ...charge,
        amountRefunded: 6000,
        isFullyRefunded: false,
        refunds: [],
      }),
      "refunded",
    );

    const row = await orderRow(order.id);
    assert.equal(row.status, "refunded");
    assert.equal(row.refundedAmount, row.total);
    assert.ok(row.refundedAt);
    assert.equal(await inventoryOf(variant.id), stock + 2);
  });

  test("leaves stock alone when the refunded order was already shipped", async () => {
    const { store, variant, order, paymentIntentId } = await paidOrder(
      "cs_shipped_refund",
      1,
    );
    await markOrderShipped(db, store.id, order.id, null, "user_test");
    const stock = await inventoryOf(variant.id);

    assert.equal(
      await syncOrderRefund(db, "acct_kickflip", {
        paymentIntentId,
        amount: 6000,
        amountRefunded: 6000,
        isFullyRefunded: true,
        refunds: [],
      }),
      "refunded",
    );
    assert.equal((await orderRow(order.id)).status, "refunded");
    assert.equal(await inventoryOf(variant.id), stock);
  });

  test("keeps a refund in another currency as a share of the order total", async () => {
    const { order, paymentIntentId } = await paidOrder("cs_converted", 2);

    await syncOrderRefund(db, "acct_kickflip", {
      paymentIntentId,
      amount: 1_160_000,
      amountRefunded: 290_000,
      isFullyRefunded: false,
      refunds: [],
    });
    assert.equal((await orderRow(order.id)).refundedAmount, 3000);
  });

  test("ignores another account's charge and an order that isn't paid", async () => {
    const { paymentIntentId } = await paidOrder("cs_refund_account", 1);
    const refund = {
      paymentIntentId,
      amount: 6000,
      amountRefunded: 6000,
      isFullyRefunded: true,
      refunds: [],
    };
    assert.equal(await syncOrderRefund(db, "acct_rayo", refund), "missing");

    const store = await storeBySlug("kickflip");
    const variant = (await storeVariants(store.id)).at(-1);
    assert.ok(variant);
    await reserve(store.id, "cs_refund_pending", [item(variant.id, 1)]);
    assert.equal(
      await syncOrderRefund(db, "acct_kickflip", {
        ...refund,
        paymentIntentId: "pi_cs_refund_pending",
      }),
      "missing",
    );
  });
});
