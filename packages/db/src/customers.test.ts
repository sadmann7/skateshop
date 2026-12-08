import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import {
  getStoreCustomer,
  getStoreCustomerId,
  listStoreCustomers,
  searchStoreCustomers,
} from "./customers.ts";
import { getOwnerStore } from "./dashboard.ts";
import { orders } from "./schema/index.ts";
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
      stripeCheckoutSessionId: `cs_customers_${session}`,
      ...values,
    })
    .returning({ id: orders.id });
  assert.ok(row);
  return row.id;
}

const address = {
  line1: "1 Main St",
  city: "Portland",
  postalCode: "97201",
};

describe("dashboard customers queries", async () => {
  const kickflip = await getOwnerStore(db, "user_test", "kickflip");
  const rayo = await getOwnerStore(db, "user_test", "rayo");
  assert.ok(kickflip);
  assert.ok(rayo);

  const firstPaid = await insertOrder(kickflip.id, {
    email: "Mia@Example.com",
    total: 3000,
    shippingAddress: { ...address, name: "Mia Chen", country: "us" },
    paidAt: new Date("2026-11-01T10:00:00Z"),
  });
  const secondPaid = await insertOrder(kickflip.id, {
    email: "mia@example.com",
    status: "refunded",
    total: 2000,
    refundedAmount: 500,
    shippingAddress: { ...address, name: "Mia C.", country: "CA" },
    paidAt: new Date("2026-12-01T10:00:00Z"),
  });
  const pending = await insertOrder(kickflip.id, {
    email: "mia@example.com",
    status: "pending",
    total: 9999,
    createdAt: new Date("2026-12-05T10:00:00Z"),
  });
  const onlyPending = await insertOrder(kickflip.id, {
    email: "nopay@example.com",
    status: "pending",
  });
  await insertOrder(kickflip.id, {
    email: "lee@example.com",
    total: 500,
    shippingAddress: { ...address, name: "Lee Park", country: "US" },
    paidAt: new Date("2026-10-01T10:00:00Z"),
  });
  const otherStore = await insertOrder(rayo.id, {
    email: "mia@example.com",
    total: 7000,
    paidAt: new Date("2026-12-02T10:00:00Z"),
  });

  test("groups paid orders by lower-cased email within one store", async () => {
    const result = await listStoreCustomers(db, kickflip.id, {
      query: "example.com",
      sorting: [{ id: "spent", desc: true }],
    });
    const mia = result.customers.find((row) => row.id === firstPaid);
    assert.ok(mia);
    assert.equal(mia.email, "mia@example.com");
    assert.equal(mia.name, "Mia C.");
    assert.equal(mia.country, "CA");
    assert.equal(mia.orderCount, 2);
    assert.equal(mia.totalSpent, 4500);
    assert.deepEqual(mia.lastOrderAt, new Date("2026-12-01T10:00:00Z"));
    assert.equal(
      result.customers.some((row) => row.email === "nopay@example.com"),
      false,
    );
    assert.deepEqual(result.customers.map((row) => row.email).slice(0, 2), [
      "mia@example.com",
      "lee@example.com",
    ]);
  });

  test("filters by name, country and last order date", async () => {
    const byName = await listStoreCustomers(db, kickflip.id, {
      query: "lee park",
    });
    assert.deepEqual(
      byName.customers.map((row) => row.email),
      ["lee@example.com"],
    );

    const byCountry = await listStoreCustomers(db, kickflip.id, {
      countries: ["CA"],
    });
    assert.ok(byCountry.customers.every((row) => row.country === "CA"));
    assert.ok(byCountry.customers.some((row) => row.id === firstPaid));
    assert.ok(byCountry.countries.some((row) => row.country === "CA"));

    const byDate = await listStoreCustomers(db, kickflip.id, {
      query: "example.com",
      from: new Date("2026-09-30T00:00:00Z"),
      to: new Date("2026-10-02T00:00:00Z"),
    });
    assert.deepEqual(
      byDate.customers.map((row) => row.email),
      ["lee@example.com"],
    );
  });

  test("searches for the command menu", async () => {
    const results = await searchStoreCustomers(db, kickflip.id, "MIA");
    assert.deepEqual(results, [
      { id: firstPaid, name: "Mia C.", email: "mia@example.com" },
    ]);
    assert.deepEqual(await searchStoreCustomers(db, kickflip.id, "  "), []);
  });

  test("loads one customer from any of their paid orders", async () => {
    assert.equal(
      await getStoreCustomerId(db, kickflip.id, secondPaid),
      firstPaid,
    );
    assert.equal(await getStoreCustomerId(db, kickflip.id, pending), undefined);
    assert.equal(
      await getStoreCustomerId(db, kickflip.id, onlyPending),
      undefined,
    );
    assert.equal(
      await getStoreCustomerId(db, kickflip.id, otherStore),
      undefined,
    );
    assert.equal(await getStoreCustomer(db, rayo.id, firstPaid), undefined);

    const customer = await getStoreCustomer(db, kickflip.id, secondPaid);
    assert.ok(customer);
    assert.equal(customer.id, firstPaid);
    assert.equal(customer.orderCount, 2);
    assert.equal(customer.totalSpent, 4500);
    assert.equal(customer.totalRefunded, 500);
    assert.deepEqual(
      customer.orders.map((order) => order.id),
      [pending, secondPaid, firstPaid],
    );
    assert.deepEqual(
      customer.addresses.map((entry) => entry.address.country),
      ["CA", "us"],
    );
  });
});
