import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import { saveProduct } from "./catalog.ts";
import { getMemberStore } from "./dashboard.ts";
import {
  exportStoreCustomers,
  exportStoreOrders,
  exportStoreProducts,
} from "./exports.ts";
import { orderItems, orders, variants } from "./schema/index.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

let session = 0;

async function insertOrder(
  storeId: string,
  values: Partial<typeof orders.$inferInsert> = {},
) {
  session += 1;
  const [row] = await db
    .insert(orders)
    .values({
      storeId,
      status: "paid",
      locale: "en",
      currency: "usd",
      subtotal: 1000,
      total: 1000,
      stripeAccountId: "acct_test",
      stripeCheckoutSessionId: `cs_exports_${session}`,
      paidAt: new Date("2026-12-01T10:00:00Z"),
      ...values,
    })
    .returning({ id: orders.id });
  assert.ok(row);
  return row.id;
}

async function collect<T>(batches: AsyncGenerator<T[]>) {
  const all: T[][] = [];
  for await (const batch of batches) all.push(batch);
  return all;
}

const kickflip = await getMemberStore(db, "user_test", "kickflip");
const rayo = await getMemberStore(db, "user_test", "rayo");
assert.ok(kickflip && rayo);

describe("exportStoreOrders", () => {
  test("reads every matching order of the store in the list's order, with line items", async () => {
    const [variant] = await db
      .select({ id: variants.id, sku: variants.sku })
      .from(variants)
      .where(eq(variants.storeId, kickflip.id))
      .limit(1);
    assert.ok(variant);

    const cheap = await insertOrder(kickflip.id, {
      email: "ana@orders.export.test",
      subtotal: 2000,
      discountTotal: 500,
      discountCode: "SAVE5",
      shippingTotal: 700,
      taxTotal: 120,
      total: 2320,
      refundedAmount: 1000,
    });
    const dear = await insertOrder(kickflip.id, {
      email: "ben@orders.export.test",
      total: 9000,
    });
    await insertOrder(kickflip.id, {
      email: "cy@orders.export.test",
      status: "pending",
      paidAt: null,
    });
    await insertOrder(rayo.id, { email: "dee@orders.export.test" });

    await db.insert(orderItems).values([
      {
        orderId: cheap,
        storeId: kickflip.id,
        variantId: variant.id,
        productName: "Deck",
        variantName: "8.25",
        unitPrice: 1000,
        quantity: 2,
        refundedQuantity: 1,
      },
      {
        orderId: dear,
        storeId: kickflip.id,
        variantId: null,
        productName: "Removed wheel",
        variantName: "Default",
        unitPrice: 9000,
        quantity: 1,
      },
    ]);

    const batches = await collect(
      exportStoreOrders(
        db,
        kickflip.id,
        {
          query: "orders.export.test",
          statuses: ["paid"],
          sorting: [{ id: "total", desc: false }],
        },
        1,
      ),
    );

    assert.deepEqual(
      batches.map((batch) => batch.map((order) => order.id)),
      [[cheap], [dear]],
    );
    const [first] = batches[0] ?? [];
    assert.ok(first);
    assert.equal(first.discountCode, "SAVE5");
    assert.equal(first.refundedAmount, 1000);
    assert.deepEqual(first.items, [
      {
        orderId: cheap,
        productName: "Deck",
        variantName: "8.25",
        sku: variant.sku,
        unitPrice: 1000,
        quantity: 2,
        refundedQuantity: 1,
      },
    ]);
    assert.equal(batches[1]?.[0]?.items[0]?.sku, null);
  });

  test("keeps to the date range", async () => {
    const inside = await insertOrder(kickflip.id, {
      email: "in@range.export.test",
      paidAt: new Date("2026-06-10T10:00:00Z"),
    });
    await insertOrder(kickflip.id, {
      email: "out@range.export.test",
      paidAt: new Date("2026-06-12T10:00:00Z"),
    });

    const batches = await collect(
      exportStoreOrders(db, kickflip.id, {
        query: "range.export.test",
        from: new Date("2026-06-10T00:00:00Z"),
        to: new Date("2026-06-11T00:00:00Z"),
      }),
    );
    assert.deepEqual(
      batches.flat().map((order) => order.id),
      [inside],
    );
  });
});

describe("exportStoreCustomers", () => {
  test("reads every matching customer of the store in the list's order", async () => {
    await insertOrder(kickflip.id, {
      email: "Kim@Customers.Export.test",
      total: 3000,
      shippingAddress: {
        name: "Kim Lee",
        line1: "1 Main St",
        city: "Portland",
        postalCode: "97201",
        country: "us",
      },
      paidAt: new Date("2026-11-01T10:00:00Z"),
    });
    await insertOrder(kickflip.id, {
      email: "kim@customers.export.test",
      total: 2000,
      refundedAmount: 500,
      paidAt: new Date("2026-12-01T10:00:00Z"),
    });
    await insertOrder(kickflip.id, {
      email: "lou@customers.export.test",
      total: 9000,
    });
    await insertOrder(rayo.id, { email: "max@customers.export.test" });

    const batches = await collect(
      exportStoreCustomers(
        db,
        kickflip.id,
        {
          query: "customers.export.test",
          sorting: [{ id: "spent", desc: true }],
        },
        1,
      ),
    );

    assert.deepEqual(batches, [
      [
        {
          email: "lou@customers.export.test",
          name: null,
          country: null,
          orderCount: 1,
          totalSpent: 9000,
          firstOrderAt: new Date("2026-12-01T10:00:00Z"),
          lastOrderAt: new Date("2026-12-01T10:00:00Z"),
        },
      ],
      [
        {
          email: "kim@customers.export.test",
          name: "Kim Lee",
          country: "US",
          orderCount: 2,
          totalSpent: 4500,
          firstOrderAt: new Date("2026-11-01T10:00:00Z"),
          lastOrderAt: new Date("2026-12-01T10:00:00Z"),
        },
      ],
    ]);
  });

  test("writes each customer once when one pays during the export", async () => {
    for (const [email, day] of [
      ["a@moving.export.test", "2026-10-01"],
      ["b@moving.export.test", "2026-10-02"],
      ["c@moving.export.test", "2026-10-03"],
    ] as const) {
      await insertOrder(kickflip.id, {
        email,
        paidAt: new Date(`${day}T10:00:00Z`),
      });
    }

    const emails: string[] = [];
    for await (const batch of exportStoreCustomers(
      db,
      kickflip.id,
      { query: "moving.export.test" },
      1,
    )) {
      emails.push(...batch.map((customer) => customer.email));
      if (emails.length === 1) {
        await insertOrder(kickflip.id, {
          email: "a@moving.export.test",
          paidAt: new Date("2026-10-04T10:00:00Z"),
        });
      }
    }

    assert.deepEqual(emails, [
      "c@moving.export.test",
      "b@moving.export.test",
      "a@moving.export.test",
    ]);
  });
});

describe("exportStoreProducts", () => {
  test("reads the store's products matching the list's filters, in the list's order, with options, variants and images", async () => {
    for (const [name, status] of [
      ["Export Board B", "active"],
      ["Export Board A", "draft"],
      ["Export Board C", "archived"],
    ] as const) {
      const saved = await saveProduct(db, kickflip.id, null, {
        status,
        locale: "en",
        name,
        description: `${name} description`,
        slug: name.toLowerCase().replaceAll(" ", "-"),
        options: [
          { name: "Width", values: [{ value: "8.0" }, { value: "8.5" }] },
        ],
        variants: [
          {
            name: "8.5",
            sku: null,
            price: 6000,
            inventory: 2,
            optionValues: [1],
          },
          {
            name: "8.0",
            sku: `${name}-80`,
            price: 5500,
            inventory: 1,
            optionValues: [0],
          },
        ],
      });
      assert.ok(saved.productId);
    }
    await saveProduct(db, rayo.id, null, {
      status: "active",
      locale: "en",
      name: "Export Board Elsewhere",
      description: null,
      slug: "export-board-elsewhere",
      variants: [{ name: "Default", sku: null, price: 100, inventory: 0 }],
    });

    const batches = await collect(
      exportStoreProducts(
        db,
        kickflip.id,
        {
          locale: "en",
          name: "export board",
          statuses: ["active", "draft"],
          sorting: [{ id: "name", desc: false }],
        },
        1,
      ),
    );

    assert.equal(batches.length, 2);
    assert.deepEqual(batches.flat(), [
      {
        status: "draft",
        slug: "export-board-a",
        name: "Export Board A",
        description: "Export Board A description",
        options: ["Width"],
        variants: [
          {
            name: "8.5",
            sku: null,
            price: 6000,
            inventory: 2,
            values: ["8.5"],
          },
          {
            name: "8.0",
            sku: "Export Board A-80",
            price: 5500,
            inventory: 1,
            values: ["8.0"],
          },
        ],
        images: [],
      },
      {
        status: "active",
        slug: "export-board-b",
        name: "Export Board B",
        description: "Export Board B description",
        options: ["Width"],
        variants: [
          {
            name: "8.5",
            sku: null,
            price: 6000,
            inventory: 2,
            values: ["8.5"],
          },
          {
            name: "8.0",
            sku: "Export Board B-80",
            price: 5500,
            inventory: 1,
            values: ["8.0"],
          },
        ],
        images: [],
      },
    ]);
  });
});
