import { getOwnerProduct, saveProduct } from "@skateshop/db/catalog";
import { getOwnerStore } from "@skateshop/db/dashboard";
import { exportStoreProducts } from "@skateshop/db/exports";
import { findProductImportMatches } from "@skateshop/db/product-import";
import { createTestDb } from "@skateshop/db/testing";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import { getProductExportRows, productExportHeader } from "./csv-export.ts";
import { createCsvStream, mapBatches } from "./csv.ts";
import {
  type ExistingProduct,
  planProductImport,
  readProductImport,
} from "./product-import.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

const origin = "https://kickflip.skateshop.test";

type Store = NonNullable<Awaited<ReturnType<typeof getOwnerStore>>>;

async function getStore(slug: string) {
  const store = await getOwnerStore(db, "user_test", slug);
  assert.ok(store);
  return store;
}

async function exportCsv(store: Store, name: string) {
  const batches = mapBatches(
    exportStoreProducts(db, store.id, { locale: store.defaultLocale, name }, 2),
    (product) => getProductExportRows(product, store.currency, origin),
  );
  return new Response(createCsvStream(productExportHeader, batches)).text();
}

async function snapshotCatalog(store: Store) {
  const ids = await db.query.products.findMany({
    columns: { id: true },
    where: (products, { eq }) => eq(products.storeId, store.id),
    orderBy: (products, { asc }) => [asc(products.id)],
  });
  return Promise.all(
    ids.map(({ id }) => getOwnerProduct(db, store.id, id, store.defaultLocale)),
  );
}

async function importCsv(store: Store, text: string) {
  const { products, errors } = readProductImport(text, store.currency);
  assert.deepEqual(errors, []);
  const matches = await findProductImportMatches(
    db,
    store.id,
    products.map((product) => product.handle),
    products.flatMap((product) =>
      product.variants.flatMap((variant) => (variant.sku ? [variant.sku] : [])),
    ),
  );
  const existingById = new Map<string, ExistingProduct>();
  for (const productId of new Set([
    ...matches.bySlug.values(),
    ...matches.bySku.values(),
  ])) {
    const existing = await getOwnerProduct(
      db,
      store.id,
      productId,
      store.defaultLocale,
    );
    if (existing) existingById.set(existing.id, existing);
  }
  const plans = planProductImport(
    products,
    matches,
    existingById,
    store.defaultLocale,
  );
  assert.deepEqual(
    plans.flatMap((plan) => plan.errors),
    [],
  );
  for (const plan of plans) {
    if (plan.action !== "update") continue;
    const saved = await saveProduct(db, store.id, plan.productId, plan.input);
    assert.equal(saved.error, undefined, `${plan.handle}: ${saved.error}`);
  }
  return plans;
}

describe("product CSV round trip", () => {
  test("exporting and importing the file unchanged creates and changes nothing", async () => {
    const store = await getStore("kickflip");
    const inputs = [
      {
        status: "archived" as const,
        name: "Round Trip Deck",
        description:
          '=1+1 & <b>not bold</b>\nSecond line\n\nAfter a gap, "quoted", commas',
        slug: "round-trip-deck",
        variants: [{ name: "Default", sku: null, price: 5000, inventory: 0 }],
      },
      {
        status: "draft" as const,
        name: "Round Trip Wax",
        description: "Curb wax.",
        slug: "round-trip-wax",
        seoTitle: "Curb wax for ledges",
        seoDescription: "A bar of wax that makes ledges slide.",
        variants: [
          { name: "Default", sku: "RT-WAX", price: 799, inventory: 40 },
        ],
        translations: [
          {
            locale: "es",
            name: "Cera de ida y vuelta",
            description: "Cera para bordillos.",
            slug: "cera-de-ida-y-vuelta",
            seoTitle: "Cera para bordillos",
            seoDescription: null,
            variantNames: [null],
          },
        ],
      },
      {
        status: "active" as const,
        name: 'Round Trip Tee, "Árbol"',
        description: null,
        slug: "round-trip-tee",
        options: [
          { name: "Size", values: [{ value: "S" }, { value: "M" }] },
          { name: "Color", values: [{ value: "Black" }, { value: "Café" }] },
        ],
        variants: [
          [0, 0],
          [0, 1],
          [1, 0],
          [1, 1],
        ].map(([size = 0, color = 0], index) => ({
          name: `${["S", "M"][size]} / ${["Black", "Café"][color]}`,
          sku: index === 2 ? null : `RT-TEE-${index}`,
          price: 1999 + index,
          inventory: index * 3,
          optionValues: [size, color],
        })),
      },
    ];
    for (const input of inputs) {
      const saved = await saveProduct(db, store.id, null, {
        ...input,
        locale: "en",
      });
      assert.equal(saved.error, undefined);
    }

    const before = await snapshotCatalog(store);
    const plans = await importCsv(store, await exportCsv(store, "round trip"));

    assert.deepEqual(
      plans.map((plan) => [plan.handle, plan.action]),
      [
        ["round-trip-tee", "update"],
        ["round-trip-wax", "update"],
        ["round-trip-deck", "update"],
      ],
    );
    assert.deepEqual(
      plans.flatMap((plan) => [...plan.images, ...plan.removedVariants]),
      [],
    );
    assert.deepEqual(await snapshotCatalog(store), before);
  });
});
