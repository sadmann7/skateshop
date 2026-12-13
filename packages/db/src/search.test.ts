import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import { saveProduct } from "./catalog.ts";
import { orders, productImages, stores } from "./schema/index.ts";
import { searchOwnerStore } from "./search.ts";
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
  storeId: string,
  name: string,
  status: "active" | "archived" = "active",
  locale = "en",
  sku: string | null = null,
) {
  const result = await saveProduct(db, storeId, null, {
    status,
    locale,
    name,
    description: null,
    slug: `search-${name.toLowerCase().replaceAll(" ", "-")}`,
    variants: [{ name: "Default", sku, price: 1000, inventory: 1 }],
  });
  assert.ok(result.productId, `Expected a product, got ${result.error}.`);
  return result.productId;
}

const nightDeckId = await createProduct(kickflipId, "Night Deck");
await createProduct(kickflipId, "Deck Wax", "archived");
await createProduct(kickflipId, "Deck Rails");
await createProduct(kickflipId, "Mesa de noche", "active", "es");
await createProduct(rayoId, "Rayo Deck");

async function insertOrder(storeId: string, email: string, session: string) {
  const [order] = await db
    .insert(orders)
    .values({
      storeId,
      status: "paid",
      email,
      locale: "en",
      currency: "usd",
      subtotal: 4498,
      total: 4498,
      stripeAccountId: "acct_search",
      stripeCheckoutSessionId: session,
      paidAt: new Date("2026-12-06T11:40:00Z"),
    })
    .returning({ id: orders.id });
  assert.ok(order);
  return order.id;
}

describe("searchOwnerStore", () => {
  test("finds products by a name in any language, only in the given store", async () => {
    const result = await searchOwnerStore(db, kickflipId, {
      query: "deck",
      locale: "en",
    });
    const names = result.products.map((product) => product.name);
    assert.ok(names.includes("Night Deck"));
    assert.ok(!names.includes("Rayo Deck"));

    const spanish = await searchOwnerStore(db, kickflipId, {
      query: "mesa de",
      locale: "en",
    });
    assert.deepEqual(
      spanish.products.map((product) => product.name),
      ["Mesa de noche"],
    );
  });

  test("ranks names that start with the query first and archived products last", async () => {
    const result = await searchOwnerStore(db, kickflipId, {
      query: "deck ",
      locale: "en",
      limit: 50,
    });
    const names = result.products.map((product) => product.name);
    assert.deepEqual(names.slice(0, 2), ["Deck Rails", "Deck Wax"]);
    assert.ok(names.indexOf("Night Deck") > 1);
  });

  test("finds products by a variant's SKU", async () => {
    await createProduct(
      kickflipId,
      "Spitfire Formula",
      "active",
      "en",
      "S1000-3-1",
    );
    await createProduct(rayoId, "Rayo Formula", "active", "en", "S1000-3-2");

    const result = await searchOwnerStore(db, kickflipId, {
      query: "s1000-3",
      locale: "en",
    });
    assert.deepEqual(
      result.products.map((product) => [product.name, product.matchedSku]),
      [["Spitfire Formula", "S1000-3-1"]],
    );
  });

  test("matches names whatever their accents and case", async () => {
    await createProduct(kickflipId, "Über Wheels");
    await createProduct(kickflipId, "Mo\u0308bius Grip");
    await createProduct(kickflipId, "Tabla Estándar", "active", "es");

    for (const query of ["uber whe", "ÜBER", "über", "U\u0308ber"]) {
      const result = await searchOwnerStore(db, kickflipId, {
        query,
        locale: "en",
      });
      assert.deepEqual(
        result.products.map((product) => product.name),
        ["Über Wheels"],
        query,
      );
    }
    const decomposed = await searchOwnerStore(db, kickflipId, {
      query: "mobius",
      locale: "en",
    });
    assert.deepEqual(
      decomposed.products.map((product) => product.name.normalize("NFC")),
      ["Möbius Grip"],
    );
    const spanish = await searchOwnerStore(db, kickflipId, {
      query: "estandar",
      locale: "en",
    });
    assert.ok(
      spanish.products.some((product) => product.name === "Tabla Estándar"),
    );
  });

  test("folds case the same way for the query and the name", async () => {
    await createProduct(kickflipId, "İSTANBUL DECK");
    const result = await searchOwnerStore(db, kickflipId, {
      query: "İSTANBUL",
      locale: "en",
    });
    assert.deepEqual(
      result.products.map((product) => product.name),
      ["İSTANBUL DECK"],
    );
  });

  test("returns more than five products by default", async () => {
    for (let index = 1; index <= 7; index += 1) {
      await createProduct(kickflipId, `Bulk Bushing ${index}`);
    }
    const result = await searchOwnerStore(db, kickflipId, {
      query: "bulk bushing",
      locale: "en",
    });
    assert.equal(result.products.length, 7);
  });

  test("returns each product's first image", async () => {
    await db.insert(productImages).values([
      {
        productId: nightDeckId,
        storeId: kickflipId,
        key: "search-second",
        url: "https://example.com/second.png",
        position: 1,
      },
      {
        productId: nightDeckId,
        storeId: kickflipId,
        key: "search-first",
        url: "https://example.com/first.png",
        position: 0,
      },
    ]);

    const result = await searchOwnerStore(db, kickflipId, {
      query: "night",
      locale: "en",
    });
    assert.deepEqual(
      result.products.map((product) => [product.name, product.imageUrl]),
      [["Night Deck", "https://example.com/first.png"]],
    );
  });

  test("finds orders by number or email, only in the given store", async () => {
    const kickflipOrder = await insertOrder(
      kickflipId,
      "sam@example.com",
      "cs_search_1",
    );
    const rayoOrder = await insertOrder(
      rayoId,
      "sam@example.com",
      "cs_search_2",
    );

    const byNumber = await searchOwnerStore(db, kickflipId, {
      query: `#${kickflipOrder.slice(0, 6).toUpperCase()}`,
      locale: "en",
    });
    assert.deepEqual(
      byNumber.orders.map((order) => order.id),
      [kickflipOrder],
    );

    const byEmail = await searchOwnerStore(db, kickflipId, {
      query: "sam@",
      locale: "en",
    });
    assert.deepEqual(
      byEmail.orders.map((order) => order.id),
      [kickflipOrder],
    );

    assert.deepEqual(byEmail.customers, [
      { id: kickflipOrder, name: null, email: "sam@example.com" },
    ]);
    const otherStore = await searchOwnerStore(db, kickflipId, {
      query: rayoOrder.slice(0, 8),
      locale: "en",
    });
    assert.equal(
      otherStore.orders.some((order) => order.id === rayoOrder),
      false,
    );
  });

  test("returns nothing for an empty query or one that only holds wildcards", async () => {
    assert.deepEqual(
      await searchOwnerStore(db, kickflipId, { query: "  ", locale: "en" }),
      { products: [], orders: [], customers: [] },
    );
    const wildcard = await searchOwnerStore(db, kickflipId, {
      query: "%",
      locale: "en",
    });
    assert.deepEqual(wildcard.products, []);
    assert.deepEqual(wildcard.customers, []);
  });
});
