import { and, eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import {
  collections,
  collectionTranslations,
  productCollections,
  productImages,
  products,
  productTranslations,
  stores,
  variants,
  variantTranslations,
} from "./schema/index.ts";
import {
  getProductStock,
  getSearchTerms,
  getStoreBySlug,
  getStoreCollection,
  getStoreProduct,
  listProductStock,
  listStoreCollections,
  listStoreProducts,
  listStoresBySlugs,
  searchStoreProducts,
} from "./storefront.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

async function storeBySlug(slug: string) {
  const store = await getStoreBySlug(db, slug);
  assert.ok(store, `Expected the ${slug} store.`);
  return store;
}

async function addProduct(
  storeId: string,
  status: "draft" | "active",
  translations: { locale: string; name: string; slug: string }[],
) {
  const [product] = await db
    .insert(products)
    .values({ storeId, status })
    .returning();
  assert.ok(product);
  await db
    .insert(productTranslations)
    .values(
      translations.map((t) => ({ ...t, productId: product.id, storeId })),
    );
  await db
    .insert(variants)
    .values({ productId: product.id, storeId, name: "One", price: 100 });
  return product;
}

describe("getStoreBySlug", () => {
  test("finds a store and its locales", async () => {
    const store = await storeBySlug("rayo");
    assert.equal(store.defaultLocale, "ar");
    assert.deepEqual(store.locales, ["ar", "en"]);
  });

  test("returns nothing for an unknown slug", async () => {
    assert.equal(await getStoreBySlug(db, "nope"), undefined);
  });
});

describe("listStoresBySlugs", () => {
  test("lists the stores in the order of the slugs, skipping unknown ones", async () => {
    const stores = await listStoresBySlugs(db, ["rayo", "missing", "kickflip"]);
    assert.deepEqual(
      stores.map((store) => store.slug),
      ["rayo", "kickflip"],
    );
    assert.equal(stores[1]?.name, "Kickflip Supply");
  });

  test("returns nothing for no slugs", async () => {
    assert.deepEqual(await listStoresBySlugs(db, []), []);
  });
});

describe("listStoreProducts", () => {
  test("names products in the requested locale", async () => {
    const store = await storeBySlug("kickflip");
    const list = await listStoreProducts(db, store, "es");

    assert.deepEqual(
      list.map((product) => product.slug),
      ["ejes-estandar", "lija", "ruedas-de-calle-52mm", "tabla-clasica"],
    );
  });

  test("gives the variant of a single-variant product and none for a product with options", async () => {
    const store = await storeBySlug("kickflip");
    const list = await listStoreProducts(db, store, "en");
    const grip = await getStoreProduct(db, store, "en", "grip-tape");

    assert.equal(
      list.find((product) => product.slug === "grip-tape")?.singleVariantId,
      grip?.variants[0]?.id,
    );
    assert.equal(
      list.find((product) => product.slug === "classic-deck")?.singleVariantId,
      null,
    );
  });

  test("starts at the cheapest variant and only sells out when every variant has", async (t) => {
    const store = await storeBySlug("kickflip");
    const deck = (await listStoreProducts(db, store, "en")).find(
      (product) => product.slug === "classic-deck",
    );
    assert.equal(deck?.price, 5999);
    assert.equal(deck?.isSoldOut, false);

    const grip = await getStoreProduct(db, store, "en", "grip-tape");
    assert.ok(grip);
    await db
      .update(variants)
      .set({ inventory: 0 })
      .where(eq(variants.productId, grip.id));
    t.after(async () => {
      await db
        .update(variants)
        .set({ inventory: 50 })
        .where(eq(variants.productId, grip.id));
    });

    const list = await listStoreProducts(db, store, "en");
    assert.equal(
      list.find((product) => product.slug === "grip-tape")?.isSoldOut,
      true,
    );
  });

  test("falls back to the default locale and hides drafts", async (t) => {
    const store = await storeBySlug("kickflip");
    const untranslated = await addProduct(store.id, "active", [
      { locale: "en", name: "Bushings", slug: "bushings" },
    ]);
    const draft = await addProduct(store.id, "draft", [
      { locale: "en", name: "Secret Deck", slug: "secret-deck" },
      { locale: "es", name: "Tabla secreta", slug: "tabla-secreta" },
    ]);
    t.after(async () => {
      await db.delete(products).where(eq(products.id, untranslated.id));
      await db.delete(products).where(eq(products.id, draft.id));
    });

    const slugs = (await listStoreProducts(db, store, "es")).map(
      (product) => product.slug,
    );
    assert.ok(slugs.includes("bushings"));
    assert.ok(!slugs.includes("tabla-secreta"));
  });
});

describe("product images on the storefront", () => {
  test("lists a product with its first image, and one without with none", async (t) => {
    const store = await storeBySlug("kickflip");
    const deck = await getStoreProduct(db, store, "en", "classic-deck");
    assert.ok(deck);
    await db.insert(productImages).values([
      {
        productId: deck.id,
        storeId: store.id,
        key: "deck-side",
        url: "https://app.ufs.sh/f/deck-side",
        position: 1,
      },
      {
        productId: deck.id,
        storeId: store.id,
        key: "deck-top",
        url: "https://app.ufs.sh/f/deck-top",
        alt: "Top of the deck",
        position: 0,
        width: 800,
        height: 1200,
      },
    ]);
    t.after(async () => {
      await db
        .delete(productImages)
        .where(eq(productImages.productId, deck.id));
    });

    const list = await listStoreProducts(db, store, "en");
    const listed = list.find((product) => product.id === deck.id);
    assert.deepEqual(listed?.image, {
      id: listed?.image?.id,
      url: "https://app.ufs.sh/f/deck-top",
      alt: "Top of the deck",
      width: 800,
      height: 1200,
    });
    assert.equal(
      list.find((product) => product.slug === "grip-tape")?.image,
      null,
    );

    const product = await getStoreProduct(db, store, "en", "classic-deck");
    assert.deepEqual(
      product?.images.map((image) => image.url),
      ["https://app.ufs.sh/f/deck-top", "https://app.ufs.sh/f/deck-side"],
    );
  });
});

describe("getStoreProduct", () => {
  test("returns the search title and description of the locale it shows", async (t) => {
    const store = await storeBySlug("kickflip");
    const before = await getStoreProduct(db, store, "es", "tabla-clasica");
    assert.ok(before);
    assert.equal(before.seoTitle, null);
    assert.equal(before.seoDescription, null);

    await db
      .update(productTranslations)
      .set({ seoTitle: "Tabla de arce", seoDescription: "Siete capas." })
      .where(
        and(
          eq(productTranslations.productId, before.id),
          eq(productTranslations.locale, "es"),
        ),
      );
    t.after(() =>
      db
        .update(productTranslations)
        .set({ seoTitle: null, seoDescription: null })
        .where(eq(productTranslations.productId, before.id)),
    );

    const spanish = await getStoreProduct(db, store, "es", "tabla-clasica");
    const english = await getStoreProduct(db, store, "en", "classic-deck");
    assert.equal(spanish?.seoTitle, "Tabla de arce");
    assert.equal(spanish?.seoDescription, "Siete capas.");
    assert.equal(english?.seoTitle, null);
  });

  test("finds a product by its slug in the locale", async () => {
    const store = await storeBySlug("kickflip");
    const product = await getStoreProduct(db, store, "es", "tabla-clasica");

    assert.equal(product?.name, "Tabla clásica");
    assert.deepEqual(product?.slugs, {
      en: "classic-deck",
      es: "tabla-clasica",
    });
    assert.deepEqual(
      product?.variants.map((variant) => variant.name),
      ['8.0"', '8.25"', '8.5"'],
    );
  });

  test("names variants in the locale and falls back to the default name", async (t) => {
    const store = await storeBySlug("kickflip");
    const before = await getStoreProduct(db, store, "es", "tabla-clasica");
    const [first] = before?.variants ?? [];
    assert.ok(first);
    await db.insert(variantTranslations).values({
      variantId: first.id,
      storeId: store.id,
      locale: "es",
      name: "8.0 pulgadas",
    });
    t.after(() =>
      db
        .delete(variantTranslations)
        .where(eq(variantTranslations.variantId, first.id)),
    );

    const spanish = await getStoreProduct(db, store, "es", "tabla-clasica");
    const english = await getStoreProduct(db, store, "en", "classic-deck");
    assert.deepEqual(
      spanish?.variants.map((variant) => variant.name),
      ["8.0 pulgadas", '8.25"', '8.5"'],
    );
    assert.equal(english?.variants[0]?.name, '8.0"');
  });

  test("falls back to the default description when a translation has none", async (t) => {
    const store = await storeBySlug("kickflip");
    const product = await addProduct(store.id, "active", [
      { locale: "en", name: "Wax", slug: "wax" },
      { locale: "es", name: "Cera", slug: "cera" },
    ]);
    t.after(() => db.delete(products).where(eq(products.id, product.id)));
    await db
      .update(productTranslations)
      .set({ description: "Makes ledges slide." })
      .where(eq(productTranslations.slug, "wax"));

    const spanish = await getStoreProduct(db, store, "es", "cera");
    assert.equal(spanish?.name, "Cera");
    assert.equal(spanish?.description, "Makes ledges slide.");
    assert.equal(spanish?.locale, "es");
    assert.equal(spanish?.descriptionLocale, "en");
  });

  test("finds a product by its default-locale slug and gives the localized one", async () => {
    const store = await storeBySlug("kickflip");
    const product = await getStoreProduct(db, store, "es", "classic-deck");

    assert.equal(product?.slug, "tabla-clasica");
  });

  test("finds a product by an Arabic slug", async () => {
    const store = await storeBySlug("rayo");
    const product = await getStoreProduct(db, store, "ar", "لوح-البرق");

    assert.equal(product?.slugs.en, "lightning-deck");
  });

  test("ignores another store's products and drafts", async (t) => {
    const kickflip = await storeBySlug("kickflip");
    const rayo = await storeBySlug("rayo");
    assert.equal(
      await getStoreProduct(db, rayo, "en", "classic-deck"),
      undefined,
    );

    const deck = await getStoreProduct(db, kickflip, "en", "classic-deck");
    assert.ok(deck);
    await db
      .update(products)
      .set({ status: "draft" })
      .where(eq(products.id, deck.id));
    t.after(async () => {
      await db
        .update(products)
        .set({ status: "active" })
        .where(eq(products.id, deck.id));
    });

    assert.equal(
      await getStoreProduct(db, kickflip, "en", "classic-deck"),
      undefined,
    );
  });

  test("falls back to any saved translation when a store changes its default locale", async (t) => {
    const kickflip = await storeBySlug("kickflip");
    await db
      .update(stores)
      .set({ locales: ["de", "en", "es"], defaultLocale: "de" })
      .where(eq(stores.id, kickflip.id));
    t.after(async () => {
      await db
        .update(stores)
        .set({ locales: ["en", "es"], defaultLocale: "en" })
        .where(eq(stores.id, kickflip.id));
    });

    const updated = await storeBySlug("kickflip");
    const list = await listStoreProducts(db, updated, "de");
    assert.equal(list.length, 4);

    const deck = await getStoreProduct(db, updated, "de", "classic-deck");
    assert.equal(deck?.slug, "classic-deck");
    assert.equal(deck?.slugs.de, "classic-deck");
    assert.equal(deck?.slugs.es, "tabla-clasica");
  });

  test("hides archived stores from storefront lookups", async (t) => {
    const rayo = await storeBySlug("rayo");
    await db
      .update(stores)
      .set({ archivedAt: new Date() })
      .where(eq(stores.id, rayo.id));
    t.after(async () => {
      await db
        .update(stores)
        .set({ archivedAt: null })
        .where(eq(stores.id, rayo.id));
    });

    assert.equal(await getStoreBySlug(db, "rayo"), undefined);
    const listed = await listStoresBySlugs(db, ["rayo", "kickflip"]);
    assert.deepEqual(
      listed.map((store) => store.slug),
      ["kickflip"],
    );
  });
});

describe("listProductStock", () => {
  test("totals the stock of each active product in the store", async (t) => {
    const kickflip = await storeBySlug("kickflip");
    const rayo = await storeBySlug("rayo");

    const grip = await getStoreProduct(db, kickflip, "en", "grip-tape");
    const deck = await getStoreProduct(db, kickflip, "en", "classic-deck");
    assert.ok(grip && deck);
    const [firstDeckVariant] = deck.variants;
    assert.ok(firstDeckVariant);
    const deckStock = deck.variants.reduce(
      (sum, variant) => sum + variant.inventory,
      0,
    );
    await db
      .update(variants)
      .set({ inventory: 0 })
      .where(eq(variants.productId, grip.id));
    await db
      .update(variants)
      .set({ inventory: 0 })
      .where(eq(variants.id, firstDeckVariant.id));
    t.after(async () => {
      await db
        .update(variants)
        .set({ inventory: 50 })
        .where(eq(variants.productId, grip.id));
      await db
        .update(variants)
        .set({ inventory: firstDeckVariant.inventory })
        .where(eq(variants.id, firstDeckVariant.id));
    });

    const stock = new Map(
      (await listProductStock(db, kickflip.id)).map((row) => [
        row.id,
        row.stock,
      ]),
    );
    assert.equal(stock.get(grip.id), 0);
    assert.equal(stock.get(deck.id), deckStock - firstDeckVariant.inventory);
    const rayoIds = (await listProductStock(db, rayo.id)).map((row) => row.id);
    assert.ok(!rayoIds.includes(grip.id));
  });
});

describe("getProductStock", () => {
  test("gives each variant's stock and whether the store takes payments", async () => {
    const store = await storeBySlug("kickflip");
    const deck = await getStoreProduct(db, store, "en", "classic-deck");
    assert.ok(deck);

    const stock = await getProductStock(db, store.id, deck.id);
    assert.equal(stock.canAcceptPayments, store.canAcceptPayments);
    assert.deepEqual(
      stock.inventory,
      Object.fromEntries(
        deck.variants.map((variant) => [variant.id, variant.inventory]),
      ),
    );
  });

  test("gives nothing for another store's product", async () => {
    const kickflip = await storeBySlug("kickflip");
    const rayo = await storeBySlug("rayo");
    const deck = await getStoreProduct(db, kickflip, "en", "classic-deck");
    assert.ok(deck);

    const stock = await getProductStock(db, rayo.id, deck.id);
    assert.deepEqual(stock.inventory, {});
  });
});

describe("listStoreCollections", () => {
  test("lists collections in the store's order, named in the locale", async () => {
    const kickflip = await storeBySlug("kickflip");
    assert.deepEqual(
      (await listStoreCollections(db, kickflip, "es")).map(
        (collection) => collection.slug,
      ),
      ["tablas", "ruedas", "ejes", "herrajes"],
    );

    const rayo = await storeBySlug("rayo");
    const [decks] = await listStoreCollections(db, rayo, "ar");
    assert.equal(decks?.name, "ألواح");
  });

  test("leaves out collections with no active products and falls back to the default locale", async (t) => {
    const store = await storeBySlug("kickflip");
    const [empty, drafts] = await db
      .insert(collections)
      .values([
        { storeId: store.id, position: 90 },
        { storeId: store.id, position: 91 },
      ])
      .returning();
    assert.ok(empty && drafts);
    await db.insert(collectionTranslations).values([
      {
        collectionId: empty.id,
        storeId: store.id,
        locale: "en",
        name: "Empty",
        slug: "empty-shelf",
      },
      {
        collectionId: drafts.id,
        storeId: store.id,
        locale: "en",
        name: "Coming soon",
        slug: "coming-soon",
      },
    ]);
    const draft = await addProduct(store.id, "draft", [
      { locale: "en", name: "Prototype", slug: "prototype" },
    ]);
    const active = await addProduct(store.id, "active", [
      { locale: "en", name: "Kingpin", slug: "kingpin" },
    ]);
    await db.insert(productCollections).values([
      {
        collectionId: drafts.id,
        productId: draft.id,
        storeId: store.id,
        position: 0,
      },
    ]);
    t.after(async () => {
      await db.delete(collections).where(eq(collections.id, empty.id));
      await db.delete(collections).where(eq(collections.id, drafts.id));
      await db.delete(products).where(eq(products.id, draft.id));
      await db.delete(products).where(eq(products.id, active.id));
    });

    let slugs = (await listStoreCollections(db, store, "es")).map(
      (collection) => collection.slug,
    );
    assert.ok(!slugs.includes("empty-shelf"));
    assert.ok(!slugs.includes("coming-soon"));

    await db.insert(productCollections).values({
      collectionId: drafts.id,
      productId: active.id,
      storeId: store.id,
      position: 1,
    });
    const listed = await listStoreCollections(db, store, "es");
    slugs = listed.map((collection) => collection.slug);
    assert.equal(slugs.at(-1), "coming-soon");
    assert.equal(listed.at(-1)?.locale, "en");
  });
});

describe("getStoreCollection", () => {
  test("finds a collection by its slug with its active products in order", async (t) => {
    const store = await storeBySlug("kickflip");
    const decks = await getStoreCollection(db, store, "en", "decks");
    assert.ok(decks);
    assert.equal(decks.name, "Decks");
    assert.deepEqual(decks.slugs, { en: "decks", es: "tablas" });
    assert.deepEqual(
      decks.products.map((product) => product.slug),
      ["classic-deck"],
    );

    const first = await addProduct(store.id, "active", [
      { locale: "en", name: "Old School Deck", slug: "old-school-deck" },
    ]);
    const draft = await addProduct(store.id, "draft", [
      { locale: "en", name: "Prototype Deck", slug: "prototype-deck" },
    ]);
    await db.insert(productCollections).values([
      {
        collectionId: decks.id,
        productId: first.id,
        storeId: store.id,
        position: -1,
      },
      {
        collectionId: decks.id,
        productId: draft.id,
        storeId: store.id,
        position: 5,
      },
    ]);
    t.after(async () => {
      await db.delete(products).where(eq(products.id, first.id));
      await db.delete(products).where(eq(products.id, draft.id));
    });

    const updated = await getStoreCollection(db, store, "en", "decks");
    assert.deepEqual(
      updated?.products.map((product) => product.slug),
      ["old-school-deck", "classic-deck"],
    );
  });

  test("finds a collection by its default-locale slug and gives the localized one", async () => {
    const store = await storeBySlug("kickflip");
    const decks = await getStoreCollection(db, store, "es", "decks");
    assert.equal(decks?.slug, "tablas");
    assert.equal(decks?.name, "Tablas");
    assert.equal(decks?.products[0]?.name, "Tabla clásica");
  });

  test("ignores another store's collections", async () => {
    const rayo = await storeBySlug("rayo");
    assert.equal(await getStoreCollection(db, rayo, "ar", "tablas"), undefined);
    assert.equal(await getStoreCollection(db, rayo, "ar", "nope"), undefined);
  });
});

describe("searchStoreProducts", () => {
  test("splits a search into words and drops punctuation", () => {
    assert.deepEqual(getSearchTerms("  Street-WHEELS, 52mm!! "), [
      "street",
      "wheels",
      "52mm",
    ]);
    assert.deepEqual(getSearchTerms("'):* & | !"), []);
    assert.deepEqual(getSearchTerms("عجلات الشارع"), ["عجلات", "الشارع"]);
    assert.deepEqual(getSearchTerms("مَحامِل"), ["مَحامِل"]);
    assert.deepEqual(getSearchTerms("cafe\u0301"), ["café"]);
  });

  test("matches every word as a prefix and stems it in the locale", async () => {
    const kickflip = await storeBySlug("kickflip");
    const rayo = await storeBySlug("rayo");
    const slugs = async (
      store: typeof kickflip,
      locale: string,
      query: string,
    ) =>
      (await searchStoreProducts(db, store, locale, query)).map(
        (product) => product.slug,
      );

    assert.deepEqual(await slugs(kickflip, "en", "gri"), ["grip-tape"]);
    assert.deepEqual(await slugs(kickflip, "en", "wheel"), [
      "street-wheels-52mm",
    ]);
    assert.deepEqual(await slugs(kickflip, "en", "street wheels"), [
      "street-wheels-52mm",
    ]);
    assert.deepEqual(await slugs(kickflip, "en", "standard wheels"), []);
    assert.deepEqual(await slugs(kickflip, "es", "ruedas"), [
      "ruedas-de-calle-52mm",
    ]);
    assert.deepEqual(await slugs(rayo, "en", "bear"), ["fast-bearings"]);
    assert.deepEqual(await slugs(rayo, "en", "bearin"), ["fast-bearings"]);
    assert.deepEqual(await slugs(kickflip, "en", "'):* & |"), []);
    assert.deepEqual(await slugs(kickflip, "en", "zzzz"), []);
    assert.ok(
      !(await slugs(kickflip, "es", "de")).includes("ruedas-de-calle-52mm"),
    );
  });

  test("finds a product by its default-locale text and names it in the locale", async () => {
    const store = await storeBySlug("kickflip");
    const results = await searchStoreProducts(db, store, "es", "classic");
    assert.equal(results[0]?.slug, "tabla-clasica");
    assert.equal(results[0]?.name, "Tabla clásica");
  });

  test("searches Arabic and leaves out drafts and other stores", async (t) => {
    const rayo = await storeBySlug("rayo");
    const draft = await addProduct(rayo.id, "draft", [
      { locale: "ar", name: "لوح سري", slug: "لوح-سري" },
    ]);
    t.after(async () => {
      await db.delete(products).where(eq(products.id, draft.id));
    });

    const slugs = (await searchStoreProducts(db, rayo, "ar", "لوح")).map(
      (product) => product.slug,
    );
    assert.deepEqual(slugs, ["لوح-البرق"]);
    assert.deepEqual(
      (await searchStoreProducts(db, rayo, "ar", "محامل")).map(
        (product) => product.slug,
      ),
      ["محامل-سريعة"],
    );
    assert.deepEqual(
      (await searchStoreProducts(db, rayo, "ar", "مَحامِل")).map(
        (product) => product.slug,
      ),
      ["محامل-سريعة"],
    );
    assert.deepEqual(await searchStoreProducts(db, rayo, "ar", "grip"), []);
  });

  test("finds names despite a typo and keeps every word required", async (t) => {
    const kickflip = await storeBySlug("kickflip");
    const rayo = await storeBySlug("rayo");
    const board = await addProduct(kickflip.id, "active", [
      { locale: "en", name: "Maple Skateboard", slug: "maple-skateboard" },
    ]);
    t.after(async () => {
      await db.delete(products).where(eq(products.id, board.id));
    });
    const slugs = async (
      store: typeof kickflip,
      locale: string,
      query: string,
    ) =>
      (await searchStoreProducts(db, store, locale, query)).map(
        (product) => product.slug,
      );

    assert.deepEqual(await slugs(kickflip, "en", "skatebaord"), [
      "maple-skateboard",
    ]);
    assert.deepEqual(await slugs(kickflip, "en", "street whels"), [
      "street-wheels-52mm",
    ]);
    assert.deepEqual(await slugs(kickflip, "en", "standard whels"), []);
    assert.deepEqual(await slugs(kickflip, "es", "ruedsa"), [
      "ruedas-de-calle-52mm",
    ]);
    assert.deepEqual(await slugs(rayo, "en", "bearigns"), ["fast-bearings"]);
    assert.deepEqual(await slugs(rayo, "ar", "محامل سريعه"), ["محامل-سريعة"]);
    assert.deepEqual(await slugs(rayo, "en", "skatebaord"), []);
    assert.deepEqual(await slugs(kickflip, "en", "the street wheels"), [
      "street-wheels-52mm",
    ]);
    assert.deepEqual(await slugs(kickflip, "es", "ruedas para la calle"), [
      "ruedas-de-calle-52mm",
    ]);
    assert.deepEqual(await slugs(rayo, "ar", "محامل"), ["محامل-سريعة"]);
    assert.deepEqual(await slugs(kickflip, "en", "the"), []);
  });

  test("returns at most the limit, best matches first", async () => {
    const store = await storeBySlug("kickflip");
    const results = await searchStoreProducts(db, store, "en", "whe", {
      limit: 1,
    });
    assert.equal(results.length, 1);
  });
});
