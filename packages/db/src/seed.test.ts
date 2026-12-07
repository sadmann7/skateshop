import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { asc, count, eq, isNull, lte } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import { isLocalDatabaseUrl } from "./local-database.ts";
import * as schema from "./schema/index.ts";
import {
  collections,
  orderItems,
  orders,
  productCollections,
  productImages,
  products,
  shippingRates,
  stores,
  variants,
} from "./schema/index.ts";
import { demoStores } from "./seed-data.ts";
import { demoOrderDays } from "./seed-orders.ts";
import { seed } from "./seed.ts";

const client = new PGlite({ extensions: { btree_gist } });
const db = drizzle(client, { schema, casing: "snake_case" });
await migrate(db, {
  migrationsFolder: new URL("../drizzle", import.meta.url).pathname,
  migrationsSchema: "skateshop",
});

after(async () => {
  await client.close();
});

const now = new Date("2026-03-15T12:00:00Z");
const dayMs = 24 * 60 * 60 * 1000;

async function countRows() {
  const tables = {
    stores,
    products,
    variants,
    productImages,
    collections,
    productCollections,
    shippingRates,
    orders,
    orderItems,
  };
  const entries = await Promise.all(
    Object.entries(tables).map(async ([name, table]) => {
      const [row] = await db.select({ count: count() }).from(table);
      return [name, row?.count ?? 0] as const;
    }),
  );
  return Object.fromEntries(entries);
}

async function snapshotOrders() {
  return db
    .select({
      id: orders.id,
      storeId: orders.storeId,
      status: orders.status,
      total: orders.total,
      refundedAmount: orders.refundedAmount,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .orderBy(asc(orders.id));
}

describe("seed", () => {
  test("fills every feature and gives the same rows when run twice", async () => {
    await seed(db, "user_owner", { now });
    const firstCounts = await countRows();
    const firstOrders = await snapshotOrders();

    await seed(db, "user_owner", { now });
    assert.deepEqual(await countRows(), firstCounts);
    assert.deepEqual(await snapshotOrders(), firstOrders);

    const productCount = demoStores.reduce(
      (sum, store) => sum + store.products.length,
      0,
    );
    const orderCount = demoStores.reduce(
      (sum, store) => sum + store.orderCount,
      0,
    );
    assert.equal(firstCounts.stores, demoStores.length);
    assert.equal(firstCounts.products, productCount);
    assert.equal(firstCounts.orders, orderCount);
    assert.ok((firstCounts.orderItems ?? 0) >= orderCount);
    assert.ok((firstCounts.shippingRates ?? 0) > 0);
    assert.equal(
      firstCounts.collections,
      demoStores.reduce((sum, store) => sum + store.collections.length, 0),
    );
    assert.equal(
      firstCounts.productCollections,
      demoStores
        .flatMap((store) => store.collections)
        .reduce((sum, collection) => sum + collection.products.length, 0),
    );

    const imageless = await db
      .select({ id: products.id })
      .from(products)
      .leftJoin(productImages, eq(productImages.productId, products.id))
      .where(isNull(productImages.id));
    assert.equal(imageless.length, 0);
  });

  test("covers each order state across the last 45 days", async () => {
    const rows = await db
      .select({
        status: orders.status,
        createdAt: orders.createdAt,
        paidAt: orders.paidAt,
        shippedAt: orders.shippedAt,
        refundedAt: orders.refundedAt,
        refundedAmount: orders.refundedAmount,
        total: orders.total,
      })
      .from(orders);

    const statuses = new Set<string>(rows.map((row) => row.status));
    for (const status of ["paid", "fulfilled", "canceled", "refunded"]) {
      assert.ok(statuses.has(status), `No ${status} order.`);
    }
    assert.ok(
      rows.some(
        (row) =>
          row.status === "fulfilled" &&
          row.refundedAmount > 0 &&
          row.refundedAmount < row.total,
      ),
      "No partly refunded order.",
    );

    const oldest = Math.min(...rows.map((row) => row.createdAt.getTime()));
    assert.ok(oldest >= now.getTime() - demoOrderDays * dayMs);
    assert.ok(
      rows.filter(
        (row) =>
          row.status !== "canceled" &&
          row.createdAt.getTime() >= now.getTime() - 30 * dayMs,
      ).length > 10,
    );
    for (const row of rows) {
      for (const date of [row.paidAt, row.shippedAt, row.refundedAt]) {
        if (date) assert.ok(date.getTime() <= now.getTime());
      }
      assert.equal(row.status === "canceled", row.paidAt === null);
      assert.equal(row.status === "refunded", row.refundedAt !== null);
    }
  });

  test("leaves some variants low on stock", async () => {
    const [low] = await db
      .select({ count: count() })
      .from(variants)
      .where(lte(variants.inventory, 5));
    assert.ok((low?.count ?? 0) >= 4);
  });

  test("refuses stores another owner has claimed and changes nothing", async () => {
    const before = await countRows();
    await db
      .update(stores)
      .set({ ownerId: "user_owner" })
      .where(eq(stores.slug, "rayo"));
    await db.insert(schema.users).values({ id: "user_other" });
    await db
      .update(stores)
      .set({ ownerId: "user_other" })
      .where(eq(stores.slug, "rayo"));

    await assert.rejects(seed(db, "user_owner", { now }), /rayo/);
    assert.deepEqual(await countRows(), before);
  });

  test("seeds only the catalog when minimal", async () => {
    await db
      .update(stores)
      .set({ ownerId: "user_owner" })
      .where(eq(stores.slug, "rayo"));
    await seed(db, "user_owner", { now, isMinimal: true });
    const counts = await countRows();
    assert.equal(counts.orders, 0);
    assert.equal(counts.productImages, 0);
    assert.equal(counts.shippingRates, 0);
    assert.equal(
      counts.products,
      demoStores
        .flatMap((store) => store.products)
        .filter((product) => !product.isShowcase).length,
    );
  });
});

describe("seed with a Stripe account", () => {
  test("links it to the first demo store only", async () => {
    await seed(db, "user_owner", { now, stripeAccountId: "acct_seed_test" });
    const rows = await db
      .select({
        slug: stores.slug,
        stripeAccountId: stores.stripeAccountId,
        canAcceptPayments: stores.canAcceptPayments,
      })
      .from(stores)
      .orderBy(asc(stores.slug));
    assert.deepEqual(rows, [
      {
        slug: "kickflip",
        stripeAccountId: "acct_seed_test",
        canAcceptPayments: true,
      },
      { slug: "rayo", stripeAccountId: null, canAcceptPayments: false },
    ]);
  });
});

describe("seed with a Stripe account another store uses", () => {
  test("refuses it and changes nothing", async () => {
    await db.insert(stores).values({
      slug: "other-shop",
      name: "Other Shop",
      ownerId: "user_other",
      stripeAccountId: "acct_taken",
    });
    const before = await countRows();
    await assert.rejects(
      seed(db, "user_owner", { now, stripeAccountId: "acct_taken" }),
      /other-shop/,
    );
    assert.deepEqual(await countRows(), before);
  });
});

describe("isLocalDatabaseUrl", () => {
  test("accepts this machine and rejects other hosts", () => {
    for (const url of [
      "postgres://user:pass@localhost:5432/db",
      "postgresql://127.0.0.1/db",
      "postgres://[::1]:5432/db",
      "postgres://db.localhost/db",
      "postgres:///db?host=/var/run/postgresql",
    ]) {
      assert.equal(isLocalDatabaseUrl(url, "db.example.com"), true, url);
    }
    for (const url of [
      "postgres://user:pass@ep-cool-name.us-east-2.aws.neon.tech/db",
      "postgres://10.0.0.5/db",
      "postgres://localhost.evil.com/db",
      "postgres://localhost/db?host=db.example.com",
      "not a url",
    ]) {
      assert.equal(isLocalDatabaseUrl(url, undefined), false, url);
    }
    assert.equal(isLocalDatabaseUrl("postgres:///db", undefined), true);
    assert.equal(
      isLocalDatabaseUrl(
        "postgres://localhost/db?host=localhost&host=db.example.com",
        undefined,
      ),
      false,
    );
    assert.equal(isLocalDatabaseUrl("postgres:///db", "/tmp"), true);
    assert.equal(isLocalDatabaseUrl("postgres:///db", "db.example.com"), false);
  });
});
