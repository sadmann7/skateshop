import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import { getMemberStore } from "./dashboard.ts";
import { getStoreOrder, listStoreOrders } from "./orders.ts";
import { getStoreOverview } from "./overview.ts";
import { getSalesWindow } from "./sales-window.ts";
import { orderItems, orders, products, variants } from "./schema/index.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

describe("dashboard orders queries", () => {
  test("lists, filters, searches and paginates only the requested store's orders", async () => {
    const kickflip = await getMemberStore(db, "user_test", "kickflip");
    const rayo = await getMemberStore(db, "user_test", "rayo");
    assert.ok(kickflip);
    assert.ok(rayo);

    const now = new Date("2026-12-06T12:00:00Z");
    const fortyDaysAgo = new Date("2026-10-20T12:00:00Z");

    const [paidRecent] = await db
      .insert(orders)
      .values({
        storeId: kickflip.id,
        status: "paid",
        email: "sam@example.com",
        locale: "es",
        currency: "usd",
        subtotal: 4498,
        total: 4498,
        stripeAccountId: "acct_kickflip",
        stripeCheckoutSessionId: "cs_orders_1",
        stripePaymentIntentId: "pi_orders_1",
        paidAt: new Date("2026-12-06T11:40:00Z"),
        createdAt: new Date("2026-12-06T11:38:00Z"),
      })
      .returning({ id: orders.id });

    const [pendingOrder] = await db
      .insert(orders)
      .values({
        storeId: kickflip.id,
        status: "pending",
        email: "jo@example.com",
        locale: "en",
        currency: "usd",
        subtotal: 5999,
        total: 5999,
        stripeAccountId: "acct_kickflip",
        stripeCheckoutSessionId: "cs_orders_2",
        createdAt: new Date("2026-12-06T11:50:00Z"),
      })
      .returning({ id: orders.id });

    const [oldPaid] = await db
      .insert(orders)
      .values({
        storeId: kickflip.id,
        status: "paid",
        email: "old@example.com",
        locale: "en",
        currency: "usd",
        subtotal: 1999,
        total: 1999,
        stripeAccountId: "acct_kickflip",
        stripeCheckoutSessionId: "cs_orders_3",
        paidAt: fortyDaysAgo,
        createdAt: fortyDaysAgo,
      })
      .returning({ id: orders.id });

    await db.insert(orders).values({
      storeId: rayo.id,
      status: "paid",
      email: "sam@example.com",
      locale: "ar",
      currency: "aed",
      subtotal: 22900,
      total: 22900,
      stripeAccountId: "acct_rayo",
      stripeCheckoutSessionId: "cs_orders_rayo",
      paidAt: now,
      createdAt: now,
    });

    assert.ok(paidRecent && pendingOrder && oldPaid);

    await db.insert(orderItems).values([
      {
        orderId: paidRecent.id,
        storeId: kickflip.id,
        productName: "Street Wheels 52mm",
        variantName: "99A",
        unitPrice: 3499,
        quantity: 1,
      },
      {
        orderId: paidRecent.id,
        storeId: kickflip.id,
        productName: "Grip Tape",
        variantName: "Standard",
        unitPrice: 999,
        quantity: 2,
      },
    ]);

    const all = await listStoreOrders(db, kickflip.id, { now });
    assert.equal(all.counts.all, 3);
    assert.equal(all.counts.paid, 2);
    assert.equal(all.counts.pending, 1);
    assert.equal(all.sales.count, 2);
    assert.equal(all.sales.total, 4498 + 1999);
    assert.deepEqual(
      all.orders.map((order) => order.id),
      [pendingOrder.id, paidRecent.id, oldPaid.id],
    );

    await db
      .update(orders)
      .set({ refundedAmount: 500 })
      .where(eq(orders.id, paidRecent.id));
    const afterRefund = await listStoreOrders(db, kickflip.id, { now });
    assert.equal(afterRefund.sales.total, 3998 + 1999);
    assert.equal(all.orders[1]?.itemCount, 3);

    const paidOnly = await listStoreOrders(db, kickflip.id, {
      statuses: ["paid"],
      now,
    });
    assert.equal(paidOnly.filteredTotal, 2);
    assert.equal(paidOnly.counts.all, 3);

    const searched = await listStoreOrders(db, kickflip.id, {
      query: "SAM@EXAMPLE",
      now,
    });
    assert.deepEqual(
      searched.orders.map((order) => order.id),
      [paidRecent.id],
    );

    const paged = await listStoreOrders(db, kickflip.id, {
      page: 2,
      perPage: 2,
      now,
    });
    assert.deepEqual(
      paged.orders.map((order) => order.id),
      [oldPaid.id],
    );

    const clamped = await listStoreOrders(db, kickflip.id, {
      page: 500_000_000_000_000_000,
      perPage: 2,
      now,
    });
    assert.equal(clamped.page, 2);
    assert.equal(clamped.pageCount, 2);
    assert.deepEqual(
      clamped.orders.map((order) => order.id),
      [oldPaid.id],
    );

    const paidOrPending = await listStoreOrders(db, kickflip.id, {
      statuses: ["paid", "pending"],
      sorting: [{ id: "total", desc: false }],
      now,
    });
    assert.deepEqual(
      paidOrPending.orders.map((order) => order.total),
      [1999, 4498, 5999],
    );
    assert.equal(paidOrPending.filteredTotal, 3);

    const byBuyer = await listStoreOrders(db, kickflip.id, {
      sorting: [{ id: "buyer", desc: true }],
      now,
    });
    assert.deepEqual(
      byBuyer.orders.map((order) => order.email),
      ["sam@example.com", "old@example.com", "jo@example.com"],
    );

    const inRange = await listStoreOrders(db, kickflip.id, {
      from: new Date("2026-12-06T00:00:00Z"),
      to: new Date("2026-12-07T00:00:00Z"),
      sorting: [{ id: "date", desc: false }],
      now,
    });
    assert.deepEqual(
      inRange.orders.map((order) => order.id),
      [paidRecent.id, pendingOrder.id],
    );

    const beforeRange = await listStoreOrders(db, kickflip.id, {
      to: new Date("2026-12-06T00:00:00Z"),
      now,
    });
    assert.deepEqual(
      beforeRange.orders.map((order) => order.id),
      [oldPaid.id],
    );

    const unknownSort = await listStoreOrders(db, kickflip.id, {
      sorting: [{ id: "stripeAccountId" as "total", desc: true }],
      now,
    });
    assert.deepEqual(
      unknownSort.orders.map((order) => order.id),
      all.orders.map((order) => order.id),
    );
  });

  test("counts the same 30 days of paid orders as the overview", async () => {
    const kickflip = await getMemberStore(db, "user_test", "kickflip");
    assert.ok(kickflip);

    const now = new Date("2027-03-10T12:00:00Z");
    const paidOrder = {
      storeId: kickflip.id,
      status: "paid" as const,
      email: "window@example.com",
      locale: "en",
      currency: "usd",
      subtotal: 2500,
      total: 2500,
      stripeAccountId: "acct_kickflip",
    };
    await db.insert(orders).values([
      {
        ...paidOrder,
        stripeCheckoutSessionId: "cs_window_before",
        paidAt: new Date("2027-02-08T18:00:00Z"),
        createdAt: new Date("2027-02-08T18:00:00Z"),
      },
      {
        ...paidOrder,
        stripeCheckoutSessionId: "cs_window_today",
        paidAt: new Date("2027-03-10T09:00:00Z"),
        createdAt: new Date("2027-03-10T09:00:00Z"),
      },
    ]);

    const window = getSalesWindow("30d", now);
    const list = await listStoreOrders(db, kickflip.id, {
      from: window.start,
      to: window.end,
      now,
    });
    const overview = await getStoreOverview(db, kickflip, { now });
    assert.deepEqual(list.sales, { count: 1, total: 2500 });
    assert.deepEqual(list.sales, {
      count: overview.orders,
      total: overview.sales,
    });
  });

  test("loads one order with its items and SKU and refuses cross-store lookups", async () => {
    const kickflip = await getMemberStore(db, "user_test", "kickflip");
    const rayo = await getMemberStore(db, "user_test", "rayo");
    assert.ok(kickflip);
    assert.ok(rayo);

    const [product] = await db
      .select({ id: products.id })
      .from(products)
      .where((await import("drizzle-orm")).eq(products.storeId, kickflip.id))
      .limit(1);
    assert.ok(product);

    const [variant] = await db
      .select({ id: variants.id, sku: variants.sku })
      .from(variants)
      .where((await import("drizzle-orm")).eq(variants.productId, product.id))
      .limit(1);
    assert.ok(variant);

    const [order] = await db
      .insert(orders)
      .values({
        storeId: kickflip.id,
        status: "paid",
        email: "detail@example.com",
        locale: "en",
        currency: "usd",
        subtotal: 5999,
        total: 5999,
        stripeAccountId: "acct_kickflip",
        stripeCheckoutSessionId: "cs_detail_1",
        stripePaymentIntentId: "pi_detail_1",
        shippingAddress: {
          name: "Sam Okafor",
          line1: "123 Main St",
          city: "Columbus",
          state: "OH",
          postalCode: "43215",
          country: "US",
        },
        paidAt: new Date("2026-12-06T10:00:00Z"),
      })
      .returning({ id: orders.id });
    assert.ok(order);

    await db.insert(orderItems).values({
      orderId: order.id,
      storeId: kickflip.id,
      variantId: variant.id,
      productName: "Classic Deck",
      variantName: '8.0"',
      unitPrice: 5999,
      quantity: 1,
    });

    const loaded = await getStoreOrder(db, kickflip.id, order.id);
    assert.ok(loaded);
    assert.equal(loaded.email, "detail@example.com");
    assert.equal(loaded.shippingAddress?.name, "Sam Okafor");
    assert.equal(loaded.shippingTotal, 0);
    assert.equal(loaded.refundedAmount, 0);
    assert.equal(loaded.shippedAt, null);
    assert.equal(loaded.items.length, 1);
    assert.equal(loaded.items[0]?.sku, variant.sku);

    const crossStore = await getStoreOrder(db, rayo.id, order.id);
    assert.equal(crossStore, undefined);
  });
});
