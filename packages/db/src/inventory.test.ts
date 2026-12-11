import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import {
  type ProductInput,
  saveProduct,
  setProductArchived,
} from "./catalog.ts";
import { addCollectionProduct, saveCollection } from "./collections.ts";
import {
  listInventory,
  listInventoryCollections,
  saveInventory,
  saveProductStatuses,
} from "./inventory.ts";
import { products, stores, variants } from "./schema/index.ts";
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
  store: string,
  slug: string,
  input: Partial<ProductInput> = {},
) {
  const result = await saveProduct(db, store, null, {
    status: "active",
    locale: "en",
    name: `Product ${slug}`,
    description: null,
    slug,
    variants: [
      { name: "139", sku: `${slug}-139`, price: 2499, inventory: 4 },
      { name: "149", sku: null, price: 2599, inventory: 0 },
    ],
    ...input,
  });
  assert.ok(result.productId, `Expected a product, got ${result.error}.`);
  return {
    productId: result.productId,
    variantIds: result.variants.map((variant) => variant.id),
  };
}

async function getVariant(id: string) {
  const [variant] = await db
    .select({
      sku: variants.sku,
      price: variants.price,
      inventory: variants.inventory,
    })
    .from(variants)
    .where(eq(variants.id, id));
  return variant;
}

async function getProductStatus(productId: string) {
  const [product] = await db
    .select({ status: products.status })
    .from(products)
    .where(eq(products.id, productId));
  return product?.status;
}

describe("listInventory", () => {
  test("lists each variant of the store's products, skipping archived ones", async () => {
    const listed = await createProduct(kickflipId, "inventory-listed");
    const archived = await createProduct(kickflipId, "inventory-archived");
    await setProductArchived(db, kickflipId, archived.productId, true);
    const other = await createProduct(rayoId, "inventory-other", {
      locale: "es",
    });

    const items = await listInventory(db, kickflipId, "en");
    const ids = new Set(items.map((item) => item.id));

    assert.deepEqual(
      items
        .filter((item) => item.productId === listed.productId)
        .map(({ productName, name, sku, price, inventory }) => ({
          productName,
          name,
          sku,
          price,
          inventory,
        })),
      [
        {
          productName: "Product inventory-listed",
          name: "139",
          sku: "inventory-listed-139",
          price: 2499,
          inventory: 4,
        },
        {
          productName: "Product inventory-listed",
          name: "149",
          sku: null,
          price: 2599,
          inventory: 0,
        },
      ],
    );
    assert.ok(archived.variantIds.every((id) => !ids.has(id)));
    assert.ok(other.variantIds.every((id) => !ids.has(id)));
  });

  test("names a product in the store's other locale when the asked one is missing", async () => {
    const { productId } = await createProduct(
      kickflipId,
      "inventory-fallback",
      {
        locale: "de",
        name: "Achse",
      },
    );

    const items = await listInventory(db, kickflipId, "en");
    assert.equal(
      items.find((item) => item.productId === productId)?.productName,
      "Achse",
    );
  });
});

describe("listInventoryCollections", () => {
  test("lists the store's collections with the products each holds", async () => {
    const { productId } = await createProduct(kickflipId, "inventory-shelf");
    const saved = await saveCollection(db, kickflipId, null, {
      locale: "en",
      name: "Shelf",
      description: null,
      slug: "inventory-shelf",
      translations: [],
    });
    assert.ok(saved.collectionId, `Expected a collection, got ${saved.error}.`);
    await addCollectionProduct(db, kickflipId, saved.collectionId, productId);

    const collections = await listInventoryCollections(db, kickflipId, "en");
    assert.deepEqual(
      collections.find((collection) => collection.id === saved.collectionId),
      { id: saved.collectionId, name: "Shelf", productIds: [productId] },
    );
    const rayoCollections = await listInventoryCollections(db, rayoId, "en");
    assert.ok(
      rayoCollections.every(
        (collection) =>
          collection.id !== saved.collectionId &&
          !collection.productIds.includes(productId),
      ),
    );
  });
});

describe("saveInventory", () => {
  test("saves prices, SKUs and stock for many variants at once", async () => {
    const { variantIds } = await createProduct(kickflipId, "inventory-bulk");
    const [first, second] = variantIds;
    assert.ok(first && second);

    const results = await saveInventory(db, kickflipId, [
      { variantId: first, price: 1999, sku: "BULK-1" },
      { variantId: second, sku: null, inventory: { loaded: 0, value: 12 } },
    ]);

    assert.deepEqual(results, [
      { variantId: first, sku: "BULK-1", price: 1999, inventory: 4 },
      { variantId: second, sku: null, price: 2599, inventory: 12 },
    ]);
  });

  test("adds a stock change to stock that checkout has since taken", async () => {
    const { variantIds } = await createProduct(kickflipId, "inventory-held");
    const [variantId] = variantIds;
    assert.ok(variantId);
    await db
      .update(variants)
      .set({ inventory: 1 })
      .where(eq(variants.id, variantId));

    const results = await saveInventory(db, kickflipId, [
      { variantId, inventory: { loaded: 4, value: 10 } },
    ]);

    assert.deepEqual(results, [
      { variantId, sku: "inventory-held-139", price: 2499, inventory: 7 },
    ]);
  });

  test("keeps the rows that save when others fail", async () => {
    const taken = await createProduct(kickflipId, "inventory-taken");
    const { variantIds } = await createProduct(kickflipId, "inventory-partial");
    const [first, second] = variantIds;
    const [otherStoreVariant] = (
      await createProduct(rayoId, "inventory-foreign", { locale: "es" })
    ).variantIds;
    assert.ok(first && second && otherStoreVariant);
    await db
      .update(variants)
      .set({ inventory: 1 })
      .where(eq(variants.id, first));

    const results = await saveInventory(db, kickflipId, [
      { variantId: first, price: 500, inventory: { loaded: 4, value: 0 } },
      { variantId: second, sku: "inventory-taken-139" },
      { variantId: otherStoreVariant, price: 1 },
      { variantId: taken.variantIds[1] ?? "", price: 3000 },
    ]);

    assert.deepEqual(
      results.map((result) => result.error ?? null),
      ["stock-changed", "sku-taken", "not-found", null],
    );
    assert.deepEqual(await getVariant(first), {
      sku: "inventory-partial-139",
      price: 2499,
      inventory: 1,
    });
    assert.equal((await getVariant(second))?.sku, null);
    assert.equal((await getVariant(otherStoreVariant))?.price, 2499);
    assert.equal((await getVariant(taken.variantIds[1] ?? ""))?.price, 3000);
  });
});

describe("saveProductStatuses", () => {
  test("sets the store's products active or draft, skipping archived and other stores' products", async () => {
    const live = await createProduct(kickflipId, "status-live");
    const draft = await createProduct(kickflipId, "status-draft", {
      status: "draft",
    });
    const archived = await createProduct(kickflipId, "status-archived");
    await setProductArchived(db, kickflipId, archived.productId, true);
    const foreign = await createProduct(rayoId, "status-foreign", {
      locale: "es",
    });

    const results = await saveProductStatuses(db, kickflipId, [
      { productId: live.productId, status: "draft" },
      { productId: draft.productId, status: "active" },
      { productId: archived.productId, status: "active" },
      { productId: foreign.productId, status: "draft" },
    ]);

    assert.deepEqual(results, [
      { productId: live.productId, status: "draft" },
      { productId: draft.productId, status: "active" },
      { productId: archived.productId, error: "not-found" },
      { productId: foreign.productId, error: "not-found" },
    ]);
    assert.equal(await getProductStatus(live.productId), "draft");
    assert.equal(await getProductStatus(draft.productId), "active");
    assert.equal(await getProductStatus(archived.productId), "archived");
    assert.equal(await getProductStatus(foreign.productId), "active");
  });
});
