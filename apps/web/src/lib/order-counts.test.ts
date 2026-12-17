import { getStoreAnalytics } from "@skateshop/db/analytics";
import { listStoreCustomers } from "@skateshop/db/customers";
import { getMemberStore } from "@skateshop/db/dashboard";
import { exportStoreOrders } from "@skateshop/db/exports";
import { listStoreOrders } from "@skateshop/db/orders";
import { getStoreOverview } from "@skateshop/db/overview";
import { orderItems, orders } from "@skateshop/db/schema";
import { createTestDb } from "@skateshop/db/testing";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import {
  getOrdersListOptions,
  ordersTableConfig,
} from "../app/(platform)/dashboard/[slug]/orders/orders-table-config.ts";
import {
  getCsvFilename,
  getOrderExportHeader,
  getOrderExportRows,
} from "./csv-export.ts";
import { parseCsv } from "./csv-parse.ts";
import { createCsvStream, mapBatches } from "./csv.ts";
import { getOrdersHref } from "./sales-range.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

const timeZone = "America/New_York";
const now = new Date("2026-12-06T15:00:00Z");

describe("order counts", () => {
  test("agree for one month on Overview, Analytics, Orders and the CSV", async () => {
    const store = await getMemberStore(db, "user_test", "kickflip");
    assert.ok(store);
    const grip = await db.query.variants.findFirst({
      columns: { id: true },
      where: (variant, { eq }) => eq(variant.sku, "KF-GRIP"),
    });
    assert.ok(grip);

    let session = 0;
    async function insertOrder(values: Partial<typeof orders.$inferInsert>) {
      session += 1;
      const [order] = await db
        .insert(orders)
        .values({
          storeId: store!.id,
          status: "paid",
          email: `buyer${session}@counts.test`,
          locale: "es",
          currency: "usd",
          subtotal: 10000,
          total: 10000,
          stripeAccountId: "acct_counts",
          stripeCheckoutSessionId: `cs_counts_${session}`,
          createdAt: values.paidAt ?? values.createdAt ?? undefined,
          ...values,
        })
        .returning({ id: orders.id });
      assert.ok(order);
      await db.insert(orderItems).values({
        orderId: order.id,
        storeId: store!.id,
        variantId: grip!.id,
        productName: "Lija",
        variantName: "Estándar",
        unitPrice: 10000,
        quantity: 1,
      });
    }

    await insertOrder({ paidAt: new Date("2026-11-10T15:00:00Z") });
    await insertOrder({
      status: "fulfilled",
      paidAt: new Date("2026-11-15T15:00:00Z"),
      refundedAmount: 2500,
    });
    await insertOrder({
      status: "refunded",
      paidAt: new Date("2026-11-20T15:00:00Z"),
      refundedAmount: 10000,
    });
    await insertOrder({
      paidAt: new Date("2026-12-01T03:00:00Z"),
      email: "late-night@counts.test",
    });
    await insertOrder({
      status: "canceled",
      paidAt: new Date("2026-11-12T15:00:00Z"),
      refundedAmount: 10000,
      email: "canceled@counts.test",
    });
    await insertOrder({
      status: "canceled",
      paidAt: null,
      createdAt: new Date("2026-11-13T15:00:00Z"),
    });
    await insertOrder({
      status: "pending",
      paidAt: null,
      createdAt: new Date("2026-11-14T15:00:00Z"),
    });
    await insertOrder({ paidAt: new Date("2026-11-01T03:00:00Z") });

    const expected = { orders: 4, net: 10000 + 7500 + 0 + 10000 };

    const overview = await getStoreOverview(db, store, {
      now,
      range: "last-month",
      timeZone,
    });
    assert.deepEqual(
      [overview.firstDay, overview.lastDay],
      ["2026-11-01", "2026-11-30"],
    );
    assert.deepEqual(
      { orders: overview.orders, net: overview.sales },
      expected,
    );

    const analytics = await getStoreAnalytics(db, store, {
      now,
      range: "last-month",
      timeZone,
    });
    assert.deepEqual(
      { orders: analytics.totals.orders, net: analytics.totals.net },
      expected,
    );

    const href = getOrdersHref(store.slug, overview.firstDay, overview.lastDay);
    const options = getOrdersListOptions(
      ordersTableConfig.parse(new URL(href, "http://localhost").searchParams),
      timeZone,
    );
    const list = await listStoreOrders(db, store.id, { ...options, now });
    assert.deepEqual(
      { orders: list.sales.count, net: list.sales.total },
      expected,
    );
    assert.equal(list.filteredTotal, expected.orders);
    assert.equal(
      list.counts.paid + list.counts.fulfilled + list.counts.refunded,
      expected.orders,
    );
    assert.deepEqual(
      [list.counts.canceled, list.counts.pending, list.counts.all],
      [2, 1, 7],
    );

    const csv = await new Response(
      createCsvStream(
        getOrderExportHeader("orders"),
        mapBatches(exportStoreOrders(db, store.id, options), (order) =>
          getOrderExportRows(order, "orders", timeZone),
        ),
      ),
    ).text();
    const [header, ...rows] = parseCsv(csv).map((record) => record.cells);
    assert.ok(header);
    const net = rows.reduce(
      (sum, row) => sum + Number(row[header.indexOf("Net")]) * 100,
      0,
    );
    assert.deepEqual({ orders: rows.length, net }, expected);
    assert.equal(
      getCsvFilename(store.slug, "orders", now, timeZone, options),
      "kickflip-orders-2026-11.csv",
    );

    const items = await new Response(
      createCsvStream(
        getOrderExportHeader("items"),
        mapBatches(exportStoreOrders(db, store.id, options), (order) =>
          getOrderExportRows(order, "items", timeZone),
        ),
      ),
    ).text();
    const [itemHeader, ...itemRows] = parseCsv(items).map(
      (record) => record.cells,
    );
    assert.ok(itemHeader);
    assert.deepEqual(
      new Set(
        itemRows.map((row) =>
          [
            row[itemHeader.indexOf("Product")],
            row[itemHeader.indexOf("Variant")],
          ].join(" · "),
        ),
      ),
      new Set(["Grip Tape · Standard"]),
    );

    const customers = await listStoreCustomers(db, store.id, {
      query: "canceled@counts.test",
    });
    assert.equal(customers.customers.length, 0);
  });
});
