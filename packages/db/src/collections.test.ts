import { and, eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import { saveProduct } from "./catalog.ts";
import {
  addCollectionProduct,
  type CollectionInput,
  deleteCollection,
  getOwnerCollection,
  getProductCollectionIds,
  listCollectionProductOptions,
  listOwnerCollections,
  removeCollectionProduct,
  reorderCollectionProducts,
  reorderCollections,
  saveCollection,
} from "./collections.ts";
import {
  collectionTranslations,
  products,
  productTranslations,
  stores,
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

async function productId(storeId: string, slug: string) {
  const [row] = await db
    .select({ id: productTranslations.productId })
    .from(productTranslations)
    .where(
      and(
        eq(productTranslations.storeId, storeId),
        eq(productTranslations.slug, slug),
      ),
    );
  assert.ok(row, `Expected the ${slug} product.`);
  return row.id;
}

const kickflipId = await storeId("kickflip");
const rayoId = await storeId("rayo");

const sale: CollectionInput = {
  locale: "en",
  name: "Sale",
  description: "Last season's stock.",
  slug: "sale",
  translations: [
    { locale: "es", name: "Rebajas", description: null, slug: "rebajas" },
  ],
};

async function createSale(input: Partial<CollectionInput> = {}) {
  const result = await saveCollection(db, kickflipId, null, {
    ...sale,
    ...input,
  });
  assert.ok(result.collectionId, `Expected a collection, got ${result.error}.`);
  return result.collectionId;
}

describe("seeded collections", () => {
  test("list in store order with their product counts", async () => {
    const kickflip = await listOwnerCollections(db, kickflipId, "en");
    assert.deepEqual(
      kickflip.slice(0, 4).map((item) => item.slug),
      ["decks", "wheels", "trucks", "hardware"],
    );
    assert.ok(kickflip.every((item) => item.productCount > 0));

    const rayo = await listOwnerCollections(db, rayoId, "ar");
    assert.equal(rayo[0]?.name, "ألواح");
    assert.deepEqual(rayo[0]?.translatedLocales, ["ar", "en"]);
  });
});

describe("saveCollection", () => {
  test("creates a collection with its translations at the end of the store's list", async () => {
    const id = await createSale({
      slug: "sale-create",
      translations: [
        {
          locale: "es",
          name: "Rebajas",
          description: null,
          slug: "rebajas-create",
        },
      ],
    });

    const collection = await getOwnerCollection(db, kickflipId, id, "en");
    assert.equal(collection?.name, "Sale");
    assert.equal(collection?.description, "Last season's stock.");
    assert.deepEqual(collection?.translations, [
      {
        locale: "es",
        name: "Rebajas",
        description: null,
        slug: "rebajas-create",
      },
    ]);
    const listed = await listOwnerCollections(db, kickflipId, "en");
    assert.equal(listed.at(-1)?.id, id);
  });

  test("removes a translation saved with an empty name", async () => {
    const id = await createSale({
      slug: "sale-remove",
      translations: [
        {
          locale: "es",
          name: "Rebajas",
          description: null,
          slug: "rebajas-remove",
        },
      ],
    });
    const result = await saveCollection(db, kickflipId, id, {
      ...sale,
      slug: "sale-remove",
      translations: [{ locale: "es", name: "", description: null, slug: "" }],
    });
    assert.equal(result.collectionId, id);

    const collection = await getOwnerCollection(db, kickflipId, id, "en");
    assert.deepEqual(collection?.translations, []);
  });

  test("refuses a URL another collection uses, in any language", async () => {
    assert.deepEqual(
      await saveCollection(db, kickflipId, null, { ...sale, slug: "decks" }),
      { error: "slug-taken" },
    );
    assert.deepEqual(
      await saveCollection(db, kickflipId, null, { ...sale, slug: "tablas" }),
      { error: "slug-taken" },
    );
    assert.deepEqual(
      await saveCollection(db, kickflipId, null, {
        ...sale,
        slug: "sale-clash",
        translations: [
          { locale: "es", name: "Ruedas", description: null, slug: "wheels" },
        ],
      }),
      { error: "slug-taken", locale: "es" },
    );
  });

  test("lets another store use the same URL", async () => {
    const result = await saveCollection(db, rayoId, null, {
      locale: "ar",
      name: "تخفيضات",
      description: null,
      slug: "sale",
    });
    assert.ok(result.collectionId);
  });

  test("won't update another store's collection", async () => {
    const [decks] = await listOwnerCollections(db, kickflipId, "en");
    assert.ok(decks);
    assert.deepEqual(
      await saveCollection(db, rayoId, decks.id, {
        locale: "ar",
        name: "Taken",
        description: null,
        slug: "taken",
      }),
      { error: "not-found" },
    );
    const [unchanged] = await db
      .select({ name: collectionTranslations.name })
      .from(collectionTranslations)
      .where(
        and(
          eq(collectionTranslations.collectionId, decks.id),
          eq(collectionTranslations.locale, "en"),
        ),
      );
    assert.equal(unchanged?.name, "Decks");
  });
});

describe("collection products", () => {
  test("adds products at the end, reorders them and removes them", async () => {
    const id = await createSale({ slug: "sale-products", translations: [] });
    const deck = await productId(kickflipId, "classic-deck");
    const wheels = await productId(kickflipId, "street-wheels-52mm");

    assert.equal(await addCollectionProduct(db, kickflipId, id, deck), true);
    assert.equal(await addCollectionProduct(db, kickflipId, id, wheels), true);
    assert.equal(await addCollectionProduct(db, kickflipId, id, deck), true);
    let collection = await getOwnerCollection(db, kickflipId, id, "es");
    assert.deepEqual(
      collection?.products.map((product) => product.name),
      ["Tabla clásica", "Ruedas de calle 52 mm"],
    );

    assert.equal(
      await reorderCollectionProducts(db, kickflipId, id, [wheels, deck]),
      true,
    );
    assert.equal(await removeCollectionProduct(db, kickflipId, id, deck), true);
    assert.equal(await removeCollectionProduct(db, kickflipId, id, deck), true);
    collection = await getOwnerCollection(db, kickflipId, id, "en");
    assert.deepEqual(
      collection?.products.map((product) => product.id),
      [wheels],
    );
  });

  test("refuses an order that misses a product added elsewhere", async () => {
    const id = await createSale({ slug: "sale-stale", translations: [] });
    const deck = await productId(kickflipId, "classic-deck");
    const wheels = await productId(kickflipId, "street-wheels-52mm");
    await addCollectionProduct(db, kickflipId, id, deck);
    await addCollectionProduct(db, kickflipId, id, wheels);

    assert.equal(
      await reorderCollectionProducts(db, kickflipId, id, [deck]),
      false,
    );
    assert.equal(
      await reorderCollectionProducts(db, kickflipId, id, [deck, deck]),
      false,
    );
    const collection = await getOwnerCollection(db, kickflipId, id, "en");
    assert.deepEqual(
      collection?.products.map((product) => product.id),
      [deck, wheels],
    );
  });

  test("refuses products and collections from another store", async () => {
    const id = await createSale({ slug: "sale-foreign", translations: [] });
    const deck = await productId(kickflipId, "classic-deck");
    const rayoDeck = await productId(rayoId, "لوح-البرق");

    assert.equal(
      await addCollectionProduct(db, kickflipId, id, rayoDeck),
      false,
    );
    assert.equal(await addCollectionProduct(db, rayoId, id, rayoDeck), false);
    await addCollectionProduct(db, kickflipId, id, deck);
    assert.equal(await removeCollectionProduct(db, rayoId, id, deck), false);
    assert.equal(
      await reorderCollectionProducts(db, rayoId, id, [deck]),
      false,
    );
    const collection = await getOwnerCollection(db, kickflipId, id, "en");
    assert.deepEqual(
      collection?.products.map((product) => product.id),
      [deck],
    );
  });

  test("lists the collections a product is in", async () => {
    const [decks] = await listOwnerCollections(db, kickflipId, "en");
    assert.ok(decks);
    const gripTape = await productId(kickflipId, "grip-tape");
    const before = await getProductCollectionIds(db, kickflipId, gripTape);
    assert.equal(before.length, 1);

    await addCollectionProduct(db, kickflipId, decks.id, gripTape);
    const after = await getProductCollectionIds(db, kickflipId, gripTape);
    assert.deepEqual(after.sort(), [...before, decks.id].sort());
    assert.deepEqual(await getProductCollectionIds(db, rayoId, gripTape), []);
    await removeCollectionProduct(db, kickflipId, decks.id, gripTape);
  });

  test("leaves archived products out of the options", async () => {
    const options = await listCollectionProductOptions(db, kickflipId, "en");
    const statuses = await db
      .select({ id: products.id, status: products.status })
      .from(products)
      .where(eq(products.storeId, kickflipId));
    const archived = statuses.filter((row) => row.status === "archived");
    assert.ok(
      options.every((option) => !archived.some((row) => row.id === option.id)),
    );
    assert.ok(options.length > 0);
  });

  test("drops a product from its collections when it's deleted", async () => {
    const created = await saveProduct(db, kickflipId, null, {
      status: "draft",
      locale: "en",
      name: "Temporary",
      description: null,
      slug: "temporary-collection-product",
      variants: [{ name: "One", sku: null, price: 100, inventory: 0 }],
    });
    assert.ok(created.productId);
    const id = await createSale({ slug: "sale-delete", translations: [] });
    await addCollectionProduct(db, kickflipId, id, created.productId);
    await db.delete(products).where(eq(products.id, created.productId));

    const collection = await getOwnerCollection(db, kickflipId, id, "en");
    assert.deepEqual(collection?.products, []);
  });
});

describe("reorderCollections and deleteCollection", () => {
  test("reorders only with every collection of the store listed once", async () => {
    const listed = await listOwnerCollections(db, kickflipId, "en");
    const ids = listed.map((item) => item.id);
    const reversed = ids.map((_, index) => ids.at(-1 - index) ?? "");

    assert.equal(await reorderCollections(db, kickflipId, ids.slice(1)), false);
    assert.equal(
      await reorderCollections(db, kickflipId, [...ids.slice(1), ids[1] ?? ""]),
      false,
    );
    assert.equal(await reorderCollections(db, rayoId, ids), false);
    assert.equal(await reorderCollections(db, kickflipId, reversed), true);
    assert.deepEqual(
      (await listOwnerCollections(db, kickflipId, "en")).map((item) => item.id),
      reversed,
    );
    assert.equal(await reorderCollections(db, kickflipId, ids), true);
  });

  test("deletes a collection only from its own store and keeps its products", async () => {
    const id = await createSale({ slug: "sale-gone", translations: [] });
    const deck = await productId(kickflipId, "classic-deck");
    await addCollectionProduct(db, kickflipId, id, deck);

    assert.equal(await deleteCollection(db, rayoId, id), false);
    assert.equal(await deleteCollection(db, kickflipId, id), true);
    assert.equal(await getOwnerCollection(db, kickflipId, id, "en"), undefined);
    const [product] = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, deck));
    assert.ok(product);
  });
});

describe("product slugs", () => {
  test("can't be a store path that collections and search use", async () => {
    for (const slug of ["collections", "search"]) {
      await assert.rejects(
        saveProduct(db, kickflipId, null, {
          status: "draft",
          locale: "en",
          name: "Reserved",
          description: null,
          slug,
          variants: [{ name: "One", sku: null, price: 100, inventory: 0 }],
        }),
        (error: Error) => {
          const cause = error.cause as { constraint?: string } | undefined;
          assert.equal(cause?.constraint, "product_translations_slug_format");
          return true;
        },
      );
    }
  });
});
