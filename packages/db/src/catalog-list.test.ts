import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import { listOwnerProducts, saveProduct } from "./catalog.ts";
import { products, stores } from "./schema/index.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

async function storeId(slug: string) {
  const [store] = await db
    .select({ id: stores.id })
    .from(stores)
    .where(eq(stores.slug, slug));
  assert.ok(store, `Expected the ${slug} store.`);
  return store.id;
}

const kickflipId = await storeId("kickflip");
const rayoId = await storeId("rayo");

async function createProduct(
  name: string,
  status: "draft" | "active" | "archived",
  prices: number[],
  locale = "en",
) {
  const result = await saveProduct(db, kickflipId, null, {
    status,
    locale,
    name,
    description: null,
    slug: name.toLowerCase().replaceAll(" ", "-"),
    variants: prices.map((price, index) => ({
      name: `Size ${index}`,
      sku: null,
      price,
      inventory: index + 1,
    })),
  });
  assert.ok(result.productId, `Expected a product, got ${result.error}.`);
  return result.productId;
}

const cheapId = await createProduct("Zz Cheap Wax", "active", [100]);
const pricyId = await createProduct("Zz Pricy Deck", "draft", [90000, 95000]);
const spanishOnlyId = await createProduct(
  "Zz Tabla Roja",
  "archived",
  [500],
  "es",
);

const storeTotal = (
  await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.storeId, kickflipId))
).length;

describe("listOwnerProducts", () => {
  test("pages through only the store's products", async () => {
    const first = await listOwnerProducts(db, kickflipId, {
      locale: "en",
      perPage: 2,
    });
    assert.equal(first.total, storeTotal);
    assert.equal(first.pageCount, Math.ceil(storeTotal / 2));
    assert.equal(first.products.length, 2);

    const last = await listOwnerProducts(db, kickflipId, {
      locale: "en",
      perPage: 2,
      page: 10_000,
    });
    assert.equal(last.page, first.pageCount);

    const everything = await listOwnerProducts(db, kickflipId, {
      locale: "en",
      perPage: 100,
    });
    const rayo = await listOwnerProducts(db, rayoId, {
      locale: "en",
      perPage: 100,
    });
    const rayoIds = new Set(rayo.products.map((row) => row.id));
    assert.equal(
      everything.products.some((row) => rayoIds.has(row.id)),
      false,
    );
  });

  test("searches names and falls back to another locale's name", async () => {
    const result = await listOwnerProducts(db, kickflipId, {
      locale: "en",
      name: "zz ",
    });
    assert.deepEqual(
      new Set(result.products.map((row) => row.id)),
      new Set([cheapId, pricyId, spanishOnlyId]),
    );
    assert.equal(
      result.products.find((row) => row.id === spanishOnlyId)?.name,
      "Zz Tabla Roja",
    );

    const wildcard = await listOwnerProducts(db, kickflipId, {
      locale: "en",
      name: "%",
    });
    assert.equal(wildcard.total, 0);
  });

  test("filters by status and keeps counts for every status", async () => {
    const drafts = await listOwnerProducts(db, kickflipId, {
      locale: "en",
      statuses: ["draft", "archived"],
      perPage: 100,
    });
    assert.ok(drafts.products.length > 0);
    assert.ok(
      drafts.products.every((row) => row.status !== "active"),
      "Expected only draft and archived products.",
    );
    assert.equal(
      drafts.statusCounts.draft +
        drafts.statusCounts.active +
        drafts.statusCounts.archived,
      storeTotal,
    );
    assert.equal(
      drafts.total,
      drafts.statusCounts.draft + drafts.statusCounts.archived,
    );
  });

  test("sorts by price, stock and name in the database", async () => {
    const byPrice = await listOwnerProducts(db, kickflipId, {
      locale: "en",
      name: "zz",
      sorting: [{ id: "price", desc: true }],
    });
    assert.deepEqual(
      byPrice.products.map((row) => row.id),
      [pricyId, spanishOnlyId, cheapId],
    );
    assert.equal(byPrice.products[0]?.minPrice, 90000);
    assert.equal(byPrice.products[0]?.maxPrice, 95000);

    const byName = await listOwnerProducts(db, kickflipId, {
      locale: "en",
      name: "zz",
      sorting: [{ id: "name", desc: false }],
    });
    assert.deepEqual(
      byName.products.map((row) => row.name),
      ["Zz Cheap Wax", "Zz Pricy Deck", "Zz Tabla Roja"],
    );

    const all = await listOwnerProducts(db, kickflipId, {
      locale: "en",
      perPage: 100,
      sorting: [{ id: "inventory", desc: false }],
    });
    const stock = all.products.map((row) => row.inventory);
    assert.deepEqual(
      stock,
      [...stock].sort((a, b) => a - b),
    );
  });
});
