import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import {
  getOwnerProduct,
  listOwnerProducts,
  type ProductInput,
  saveProduct,
  setProductArchived,
} from "./catalog.ts";
import {
  orderItems,
  orders,
  products,
  stores,
  variants,
} from "./schema/index.ts";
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

const truck: ProductInput = {
  status: "draft",
  locale: "en",
  name: "Street Truck",
  description: "Forged baseplate.",
  slug: "street-truck",
  variants: [
    { name: "139", sku: "KF-TRUCK-139", price: 2499, inventory: 4 },
    { name: "149", sku: null, price: 2599, inventory: 0 },
  ],
};

async function createTruck(input: Partial<ProductInput> = {}) {
  const result = await saveProduct(db, kickflipId, null, {
    ...truck,
    variants: [{ name: "One", sku: null, price: 100, inventory: 1 }],
    ...input,
  });
  assert.ok(result.productId, `Expected a product, got ${result.error}.`);
  return result.productId;
}

describe("saveProduct", () => {
  test("creates a product with its translation and variants", async () => {
    const productId = await createTruck({ variants: truck.variants });

    const product = await getOwnerProduct(db, kickflipId, productId, "en");
    assert.equal(product?.name, "Street Truck");
    assert.equal(product?.status, "draft");
    assert.deepEqual(
      product?.variants.map(({ name, sku, price, inventory, isOrdered }) => ({
        name,
        sku,
        price,
        inventory,
        isOrdered,
      })),
      [
        {
          name: "139",
          sku: "KF-TRUCK-139",
          price: 2499,
          inventory: 4,
          isOrdered: false,
        },
        { name: "149", sku: null, price: 2599, inventory: 0, isOrdered: false },
      ],
    );

    const listed = (await listOwnerProducts(db, kickflipId, "en")).find(
      (row) => row.id === productId,
    );
    assert.deepEqual(listed, {
      id: productId,
      status: "draft",
      name: "Street Truck",
      slug: "street-truck",
      variantCount: 2,
      minPrice: 2499,
      maxPrice: 2599,
      inventory: 4,
    });
  });

  test("updates, reorders, adds and removes variants", async () => {
    const productId = await createTruck({
      slug: "edit-truck",
      variants: [
        { name: "A", sku: null, price: 100, inventory: 1 },
        { name: "B", sku: null, price: 200, inventory: 2 },
      ],
    });
    const before = await getOwnerProduct(db, kickflipId, productId, "en");
    const [first, second] = before?.variants ?? [];
    assert.ok(first && second);

    const result = await saveProduct(db, kickflipId, productId, {
      ...truck,
      status: "active",
      name: "Edited Truck",
      slug: "edit-truck",
      variants: [
        { ...second, price: 250 },
        { name: "C", sku: null, price: 300, inventory: 3 },
      ],
    });
    assert.equal(result.productId, productId);

    const after = await getOwnerProduct(db, kickflipId, productId, "en");
    assert.deepEqual(
      result.variants?.map((variant) => variant.id),
      after?.variants.map((variant) => variant.id),
    );
    assert.equal(after?.name, "Edited Truck");
    assert.equal(after?.status, "active");
    assert.deepEqual(
      after?.variants.map(({ name, price }) => ({ name, price })),
      [
        { name: "B", price: 250 },
        { name: "C", price: 300 },
      ],
    );
    assert.equal(after?.variants[0]?.id, second.id);
  });

  test("refuses a slug another product in the store has", async () => {
    const result = await saveProduct(db, kickflipId, null, {
      ...truck,
      slug: "classic-deck",
      variants: [{ name: "One", sku: null, price: 100, inventory: 1 }],
    });
    assert.deepEqual(result, { error: "slug-taken" });
  });

  test("refuses a slug another product uses in a different locale", async () => {
    const result = await saveProduct(db, kickflipId, null, {
      ...truck,
      slug: "tabla-clasica",
      variants: [{ name: "One", sku: null, price: 100, inventory: 1 }],
    });
    assert.deepEqual(result, { error: "slug-taken" });
  });

  test("allows the same slug in another store", async () => {
    const result = await saveProduct(db, rayoId, null, {
      ...truck,
      locale: "es",
      slug: "street-truck",
      variants: [
        { name: "One", sku: "KF-TRUCK-139", price: 100, inventory: 1 },
      ],
    });
    assert.ok(result.productId);
  });

  test("refuses a SKU another variant in the store has", async () => {
    const result = await saveProduct(db, kickflipId, null, {
      ...truck,
      slug: "sku-clash",
      variants: [{ name: "One", sku: "KF-DECK-80", price: 100, inventory: 1 }],
    });
    assert.deepEqual(result, { error: "sku-taken" });
    const listed = await listOwnerProducts(db, kickflipId, "en");
    assert.equal(
      listed.some((row) => row.slug === "sku-clash"),
      false,
    );
  });

  test("won't edit another store's product", async () => {
    const productId = await createTruck({ slug: "kickflip-only" });
    const result = await saveProduct(db, rayoId, productId, {
      ...truck,
      slug: "stolen",
    });
    assert.deepEqual(result, { error: "not-found" });
    assert.equal(await getOwnerProduct(db, rayoId, productId, "en"), undefined);
  });

  test("won't move another product's variant", async () => {
    const donorId = await createTruck({
      slug: "donor",
      variants: [{ name: "Donor", sku: null, price: 100, inventory: 1 }],
    });
    const donor = await getOwnerProduct(db, kickflipId, donorId, "en");
    const variantId = donor?.variants[0]?.id;
    assert.ok(variantId);

    const result = await saveProduct(db, kickflipId, null, {
      ...truck,
      slug: "thief",
      variants: [
        { id: variantId, name: "Taken", sku: null, price: 1, inventory: 1 },
      ],
    });
    assert.deepEqual(result, { error: "not-found" });
    const unchanged = await getOwnerProduct(db, kickflipId, donorId, "en");
    assert.equal(unchanged?.variants[0]?.name, "Donor");
  });

  test("keeps a variant that has been ordered", async () => {
    const productId = await createTruck({
      slug: "ordered-truck",
      variants: [
        { name: "Sold", sku: null, price: 100, inventory: 1 },
        { name: "Other", sku: null, price: 100, inventory: 1 },
      ],
    });
    const product = await getOwnerProduct(db, kickflipId, productId, "en");
    const [sold, other] = product?.variants ?? [];
    assert.ok(sold && other);

    const [order] = await db
      .insert(orders)
      .values({
        storeId: kickflipId,
        locale: "en",
        currency: "usd",
        subtotal: 100,
        total: 100,
        stripeAccountId: "acct_test",
        stripeCheckoutSessionId: "cs_catalog_test",
      })
      .returning({ id: orders.id });
    assert.ok(order);
    await db.insert(orderItems).values({
      orderId: order.id,
      storeId: kickflipId,
      variantId: sold.id,
      productName: "Street Truck",
      variantName: "Sold",
      unitPrice: 100,
      quantity: 1,
    });

    const reloaded = await getOwnerProduct(db, kickflipId, productId, "en");
    assert.deepEqual(
      reloaded?.variants.map((variant) => variant.isOrdered),
      [true, false],
    );

    const result = await saveProduct(db, kickflipId, productId, {
      ...truck,
      slug: "ordered-truck",
      variants: [other],
    });
    assert.deepEqual(result, { error: "variant-ordered" });
    const unchanged = await getOwnerProduct(db, kickflipId, productId, "en");
    assert.equal(unchanged?.variants.length, 2);
  });
  test("adds a stock change to stock that checkout has since taken", async () => {
    const productId = await createTruck({ slug: "held-stock" });
    const loaded = await getOwnerProduct(db, kickflipId, productId, "en");
    const variant = loaded?.variants[0];
    assert.ok(variant);
    await db
      .update(variants)
      .set({ inventory: 0 })
      .where(eq(variants.id, variant.id));

    const edit = (inventory: number) =>
      saveProduct(db, kickflipId, productId, {
        ...truck,
        slug: "held-stock",
        description: "Edited.",
        variants: [
          { ...variant, inventory, loadedInventory: variant.inventory },
        ],
      });

    assert.deepEqual((await edit(1)).variants, [
      { id: variant.id, inventory: 0 },
    ]);
    assert.deepEqual((await edit(4)).variants, [
      { id: variant.id, inventory: 3 },
    ]);
    await db
      .update(variants)
      .set({ inventory: 0 })
      .where(eq(variants.id, variant.id));
    assert.deepEqual(await edit(0), { error: "stock-changed" });
  });
});

describe("setProductArchived", () => {
  test("archives a product and brings it back as a draft", async () => {
    const productId = await createTruck({
      slug: "archive-me",
      status: "active",
    });

    assert.equal(
      await setProductArchived(db, kickflipId, productId, true),
      true,
    );
    const [archived] = await db
      .select({ status: products.status })
      .from(products)
      .where(eq(products.id, productId));
    assert.equal(archived?.status, "archived");

    await setProductArchived(db, kickflipId, productId, false);
    const restored = await getOwnerProduct(db, kickflipId, productId, "en");
    assert.equal(restored?.status, "draft");
  });

  test("won't archive another store's product", async () => {
    const productId = await createTruck({ slug: "not-yours" });
    assert.equal(await setProductArchived(db, rayoId, productId, true), false);
  });
});
