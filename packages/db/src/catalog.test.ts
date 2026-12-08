import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import {
  addProductImage,
  countProductImages,
  getOwnerProduct,
  listOwnerProducts,
  maxProductImages,
  placeProductImagesLast,
  type ProductInput,
  removeProductImage,
  reorderProductImages,
  saveProduct,
  setProductArchived,
  setProductImageAlt,
} from "./catalog.ts";
import {
  orderItems,
  orders,
  productImages,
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

    const listed = (
      await listOwnerProducts(db, kickflipId, { locale: "en", perPage: 100 })
    ).products.find((row) => row.id === productId);
    assert.ok(listed);
    const { updatedAt, ...listedFields } = listed;
    assert.ok(updatedAt instanceof Date);
    assert.deepEqual(listedFields, {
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
    const listed = await listOwnerProducts(db, kickflipId, {
      locale: "en",
      perPage: 100,
    });
    assert.equal(
      listed.products.some((row) => row.slug === "sku-clash"),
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

function image(key: string) {
  return {
    key,
    url: `https://app.ufs.sh/f/${key}`,
    width: 1200,
    height: 900,
  };
}

async function addImages(productId: string, ...keys: string[]) {
  const ids: string[] = [];
  for (const key of keys) {
    const result = await addProductImage(db, kickflipId, productId, image(key));
    assert.ok(result.id, `Expected an image, got ${result.error}.`);
    ids.push(result.id);
  }
  return ids;
}

async function imageKeys(productId: string) {
  const product = await getOwnerProduct(db, kickflipId, productId, "en");
  return product?.images.map((image) => image.url.split("/").at(-1));
}

describe("product images", () => {
  test("adds images after the existing ones", async () => {
    const productId = await createTruck({ slug: "photos-in-order" });
    await addImages(productId, "first", "second", "third");

    assert.deepEqual(await imageKeys(productId), ["first", "second", "third"]);
    assert.equal(await countProductImages(db, kickflipId, productId), 3);
    const product = await getOwnerProduct(db, kickflipId, productId, "en");
    assert.deepEqual(product?.images[0], {
      id: product?.images[0]?.id,
      url: "https://app.ufs.sh/f/first",
      alt: null,
      width: 1200,
      height: 900,
    });
  });

  test("counts no images on a product without any, and none on another store's", async () => {
    const productId = await createTruck({ slug: "no-photos" });

    assert.equal(await countProductImages(db, kickflipId, productId), 0);
    assert.equal(await countProductImages(db, rayoId, productId), null);
  });

  test("stops at the most images a product can have", async () => {
    const productId = await createTruck({ slug: "too-many-photos" });
    await addImages(
      productId,
      ...Array.from(
        { length: maxProductImages },
        (_, index) => `full-${index}`,
      ),
    );

    assert.deepEqual(
      await addProductImage(db, kickflipId, productId, image("one-more")),
      { error: "too-many" },
    );
  });

  test("won't add an image to another store's product", async () => {
    const productId = await createTruck({ slug: "photo-elsewhere" });

    assert.deepEqual(
      await addProductImage(db, rayoId, productId, image("intruder")),
      { error: "not-found" },
    );
    assert.equal(await countProductImages(db, kickflipId, productId), 0);
  });

  test("reorders images only with each of them listed once", async () => {
    const productId = await createTruck({ slug: "photos-reordered" });
    const [a, b, c] = await addImages(productId, "a", "b", "c");
    assert.ok(a && b && c);

    assert.equal(
      await reorderProductImages(db, kickflipId, productId, [c, a, b]),
      true,
    );
    assert.deepEqual(await imageKeys(productId), ["c", "a", "b"]);

    for (const order of [
      [c, a],
      [c, a, a],
      [c, a, b, b],
    ]) {
      assert.equal(
        await reorderProductImages(db, kickflipId, productId, order),
        false,
      );
    }
    assert.equal(
      await reorderProductImages(db, rayoId, productId, [a, b, c]),
      false,
    );
    assert.deepEqual(await imageKeys(productId), ["c", "a", "b"]);
  });

  test("won't take another product's image into an order", async () => {
    const productId = await createTruck({ slug: "photos-mine" });
    const otherId = await createTruck({ slug: "photos-theirs" });
    const [mine] = await addImages(productId, "mine");
    const [theirs] = await addImages(otherId, "theirs");
    assert.ok(mine && theirs);

    assert.equal(
      await reorderProductImages(db, kickflipId, productId, [theirs]),
      false,
    );
    assert.deepEqual(await imageKeys(otherId), ["theirs"]);
  });

  test("puts uploaded images last in the order picked, keeping moves made meanwhile", async () => {
    const productId = await createTruck({ slug: "photos-uploaded" });
    const [a, b, late, early] = await addImages(
      productId,
      "up-a",
      "up-b",
      "up-late",
      "up-early",
    );
    assert.ok(a && b && late && early);
    await reorderProductImages(db, kickflipId, productId, [b, a, late, early]);
    await removeProductImage(db, kickflipId, productId, late);

    assert.equal(
      await placeProductImagesLast(db, kickflipId, productId, [early, late]),
      true,
    );
    assert.deepEqual(await imageKeys(productId), ["up-b", "up-a", "up-early"]);
    assert.equal(
      await placeProductImagesLast(db, rayoId, productId, [a]),
      false,
    );
  });

  test("sets and clears alt text", async () => {
    const productId = await createTruck({ slug: "photo-alt" });
    const [imageId] = await addImages(productId, "alt");
    assert.ok(imageId);

    assert.equal(
      await setProductImageAlt(db, kickflipId, productId, imageId, "Top view"),
      true,
    );
    let product = await getOwnerProduct(db, kickflipId, productId, "en");
    assert.equal(product?.images[0]?.alt, "Top view");

    await setProductImageAlt(db, kickflipId, productId, imageId, "");
    product = await getOwnerProduct(db, kickflipId, productId, "en");
    assert.equal(product?.images[0]?.alt, null);

    assert.equal(
      await setProductImageAlt(db, rayoId, productId, imageId, "Hijacked"),
      false,
    );
  });

  test("removes an image and returns its file key", async () => {
    const productId = await createTruck({ slug: "photo-removed" });
    const [keep, drop] = await addImages(productId, "keep", "drop");
    assert.ok(keep && drop);

    assert.equal(await removeProductImage(db, rayoId, productId, drop), null);
    assert.equal(
      await removeProductImage(db, kickflipId, productId, drop),
      "drop",
    );
    assert.deepEqual(await imageKeys(productId), ["keep"]);
    assert.equal(
      await removeProductImage(db, kickflipId, productId, drop),
      null,
    );
  });

  test("goes with its product when the product's store is deleted", async () => {
    const [store] = await db
      .insert(stores)
      .values({
        slug: "photo-cascade",
        name: "Photo Cascade",
        ownerId: "user_test",
      })
      .returning({ id: stores.id });
    assert.ok(store);
    const created = await saveProduct(db, store.id, null, {
      ...truck,
      slug: "cascade",
    });
    assert.ok(created.productId);
    await addProductImage(db, store.id, created.productId, image("cascade"));

    await db.delete(stores).where(eq(stores.id, store.id));
    const left = await db
      .select({ id: productImages.id })
      .from(productImages)
      .where(eq(productImages.key, "cascade"));
    assert.deepEqual(left, []);
  });
});

describe("product translations", () => {
  test("saves other locales with the product and removes a cleared one", async () => {
    const productId = await createTruck({
      slug: "two-language-truck",
      variants: truck.variants.map((variant) => ({ ...variant, sku: null })),
      translations: [
        {
          locale: "es",
          name: "Eje de calle",
          description: null,
          slug: "eje-de-calle",
          variantNames: ["Ancho 139", null],
        },
      ],
    });

    const saved = await getOwnerProduct(db, kickflipId, productId, "en");
    assert.equal(saved?.name, "Street Truck");
    assert.deepEqual(saved?.translations, [
      {
        locale: "es",
        name: "Eje de calle",
        description: null,
        slug: "eje-de-calle",
        seoTitle: null,
        seoDescription: null,
      },
    ]);
    assert.deepEqual(
      saved?.variants.map((variant) => variant.translations),
      [[{ locale: "es", name: "Ancho 139" }], []],
    );

    const result = await saveProduct(db, kickflipId, productId, {
      ...truck,
      slug: "two-language-truck",
      variants: (saved?.variants ?? []).map((variant) => ({
        ...variant,
        loadedInventory: variant.inventory,
      })),
      translations: [
        {
          locale: "es",
          name: "",
          description: null,
          slug: "two-language-truck",
          variantNames: [null, null],
        },
      ],
    });
    assert.equal(result.productId, productId);

    const cleared = await getOwnerProduct(db, kickflipId, productId, "en");
    assert.deepEqual(cleared?.translations, []);
    assert.deepEqual(
      cleared?.variants.map((variant) => variant.translations),
      [[], []],
    );
  });

  test("keeps translations when a save leaves them out", async () => {
    const productId = await createTruck({
      slug: "kept-truck",
      translations: [
        {
          locale: "es",
          name: "Eje guardado",
          description: null,
          slug: "eje-guardado",
          variantNames: ["Uno"],
        },
      ],
    });
    const saved = await getOwnerProduct(db, kickflipId, productId, "en");

    await saveProduct(db, kickflipId, productId, {
      ...truck,
      slug: "kept-truck",
      variants: (saved?.variants ?? []).map((variant) => ({ ...variant })),
    });

    const after = await getOwnerProduct(db, kickflipId, productId, "en");
    assert.equal(after?.translations[0]?.name, "Eje guardado");
    assert.equal(after?.variants[0]?.translations[0]?.name, "Uno");
  });

  test("reports a translated URL another product uses, with its locale", async () => {
    const result = await saveProduct(db, kickflipId, null, {
      ...truck,
      slug: "clashing-truck",
      variants: [{ name: "One", sku: null, price: 100, inventory: 1 }],
      translations: [
        {
          locale: "es",
          name: "Tabla",
          description: null,
          slug: "tabla-clasica",
          variantNames: [null],
        },
      ],
    });

    assert.deepEqual(result, { error: "slug-taken", locale: "es" });
    const { products: listed } = await listOwnerProducts(db, kickflipId, {
      locale: "en",
      name: "Clashing",
    });
    assert.equal(
      listed.some((row) => row.slug === "clashing-truck"),
      false,
    );
  });
});

describe("product options", () => {
  const wheels: ProductInput = {
    status: "draft",
    locale: "en",
    name: "Street Wheels",
    description: null,
    slug: "option-wheels",
    options: [
      { name: "Size", values: [{ value: "52mm" }, { value: "54mm" }] },
      { name: "Hardness", values: [{ value: "99A" }] },
    ],
    variants: [
      { name: "", sku: null, price: 3999, inventory: 5, optionValues: [0, 0] },
      { name: "", sku: null, price: 4199, inventory: 3, optionValues: [1, 0] },
    ],
    translations: [
      {
        locale: "es",
        name: "Ruedas",
        description: null,
        slug: "ruedas-opciones",
        variantNames: [],
        optionNames: ["Tamaño", null],
        optionValues: [[null, null], ["Dureza 99A"]],
      },
    ],
  };

  test("names variants after their values and translates them", async () => {
    const result = await saveProduct(db, kickflipId, null, wheels);
    assert.ok(result.productId);

    const saved = await getOwnerProduct(db, kickflipId, result.productId, "en");
    assert.deepEqual(
      saved?.variants.map((variant) => variant.name),
      ["52mm / 99A", "54mm / 99A"],
    );
    assert.deepEqual(
      saved?.variants.map((variant) => variant.translations),
      [
        [{ locale: "es", name: "52mm / Dureza 99A" }],
        [{ locale: "es", name: "54mm / Dureza 99A" }],
      ],
    );
    assert.deepEqual(
      saved?.options.map((option) => [
        option.name,
        option.translations,
        option.values.map((value) => [value.value, value.translations]),
      ]),
      [
        [
          "Size",
          [{ locale: "es", name: "Tamaño" }],
          [
            ["52mm", []],
            ["54mm", []],
          ],
        ],
        ["Hardness", [], [["99A", [{ locale: "es", value: "Dureza 99A" }]]]],
      ],
    );
    const [size, hardness] = saved?.options ?? [];
    assert.deepEqual(saved?.variants[1]?.optionValueIds, [
      size?.values[1]?.id,
      hardness?.values[0]?.id,
    ]);
  });

  test("renames values in place and removes the options a save leaves out", async () => {
    const result = await saveProduct(db, kickflipId, null, {
      ...wheels,
      slug: "renamed-wheels",
      translations: [],
    });
    assert.ok(result.productId);
    const saved = await getOwnerProduct(db, kickflipId, result.productId, "en");
    assert.ok(saved);
    const [size] = saved.options;
    assert.ok(size);

    await saveProduct(db, kickflipId, result.productId, {
      ...wheels,
      slug: "renamed-wheels",
      translations: [],
      options: [
        {
          id: size.id,
          name: "Diameter",
          values: size.values.map((value) => ({
            id: value.id,
            value: value.value.replace("mm", " mm"),
          })),
        },
      ],
      variants: saved.variants.map((variant, index) => ({
        ...variant,
        loadedInventory: variant.inventory,
        optionValues: [index],
      })),
    });

    const renamed = await getOwnerProduct(
      db,
      kickflipId,
      result.productId,
      "en",
    );
    assert.deepEqual(
      renamed?.options.map((option) => [option.id, option.name]),
      [[size.id, "Diameter"]],
    );
    assert.deepEqual(
      renamed?.variants.map((variant) => [variant.id, variant.name]),
      saved.variants.map((variant, index) => [
        variant.id,
        ["52 mm", "54 mm"][index],
      ]),
    );
    assert.deepEqual(
      renamed?.variants.map((variant) => variant.optionValueIds),
      size.values.map((value) => [value.id]),
    );
  });

  test("rejects a variant that points at a value the product doesn't have", async () => {
    const result = await saveProduct(db, kickflipId, null, {
      ...wheels,
      slug: "broken-wheels",
      translations: [],
      variants: [
        { name: "", sku: null, price: 100, inventory: 1, optionValues: [5, 0] },
      ],
    });
    assert.deepEqual(result, { error: "not-found" });
  });
});

describe("product search fields", () => {
  test("saves a search title and description in each locale and clears them when empty", async () => {
    const productId = await createTruck({
      slug: "search-truck",
      seoTitle: "Street Truck for park and street",
      seoDescription: "A forged truck that turns quick.",
      translations: [
        {
          locale: "es",
          name: "Eje de calle",
          description: null,
          slug: "eje-de-busqueda",
          seoTitle: "Eje de calle para parque",
          seoDescription: null,
          variantNames: [null],
        },
      ],
    });

    const saved = await getOwnerProduct(db, kickflipId, productId, "en");
    assert.equal(saved?.seoTitle, "Street Truck for park and street");
    assert.equal(saved?.seoDescription, "A forged truck that turns quick.");
    const spanish = saved?.translations.find((item) => item.locale === "es");
    assert.equal(spanish?.seoTitle, "Eje de calle para parque");
    assert.equal(spanish?.seoDescription, null);

    const result = await saveProduct(db, kickflipId, productId, {
      ...truck,
      slug: "search-truck",
      seoTitle: null,
      seoDescription: null,
      variants: [{ name: "One", sku: null, price: 100, inventory: 1 }],
    });
    assert.ok(result.productId, `Expected a product, got ${result.error}.`);
    const cleared = await getOwnerProduct(db, kickflipId, productId, "en");
    assert.equal(cleared?.seoTitle, null);
    assert.equal(cleared?.seoDescription, null);
  });

  test("keeps the search title and description when a save leaves them out", async () => {
    const spanish = {
      locale: "es",
      name: "Eje de calle",
      description: null,
      slug: "eje-conservado",
      variantNames: [null],
    };
    const productId = await createTruck({
      slug: "kept-search-truck",
      seoTitle: "Street Truck for park and street",
      seoDescription: "A forged truck that turns quick.",
      translations: [
        {
          ...spanish,
          seoTitle: "Eje de calle para parque",
          seoDescription: "Un eje forjado.",
        },
      ],
    });

    const result = await saveProduct(db, kickflipId, productId, {
      ...truck,
      slug: "kept-search-truck",
      variants: [{ name: "One", sku: null, price: 100, inventory: 1 }],
      translations: [spanish],
    });
    assert.ok(result.productId, `Expected a product, got ${result.error}.`);
    const saved = await getOwnerProduct(db, kickflipId, productId, "en");
    assert.equal(saved?.seoTitle, "Street Truck for park and street");
    assert.equal(saved?.seoDescription, "A forged truck that turns quick.");
    const savedSpanish = saved?.translations.find(
      (item) => item.locale === "es",
    );
    assert.equal(savedSpanish?.seoTitle, "Eje de calle para parque");
    assert.equal(savedSpanish?.seoDescription, "Un eje forjado.");
  });
});
