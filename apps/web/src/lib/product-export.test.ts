import {
  addProductImage,
  getOwnerProduct,
  type ProductInput,
  saveProduct,
} from "@skateshop/db/catalog";
import { getMemberStore } from "@skateshop/db/dashboard";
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

type Store = NonNullable<Awaited<ReturnType<typeof getMemberStore>>>;

async function getStore(slug: string) {
  const store = await getMemberStore(db, "user_test", slug);
  assert.ok(store);
  return store;
}

async function exportCsv(store: Store, name?: string) {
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
  const { products, errors } = readProductImport(
    text,
    store.currency,
    store.defaultLocale,
  );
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
  assert.equal(plans.filter((plan) => plan.action === "create").length, 0);
  for (const plan of plans) {
    if (plan.action !== "update") continue;
    const saved = await saveProduct(db, store.id, plan.productId, plan.input);
    assert.equal(saved.error, undefined, `${plan.handle}: ${saved.error}`);
  }
  return plans;
}

async function createProduct(
  store: Store,
  input: Omit<ProductInput, "locale">,
) {
  const saved = await saveProduct(db, store.id, null, {
    ...input,
    locale: "en",
  });
  assert.ok(saved.productId, saved.error);
  return saved.productId;
}

async function getStock(store: Store, sku: string) {
  const { rows } = await client.query<{ inventory: number }>(
    "select inventory from skateshop.variants where store_id = $1 and sku = $2",
    [store.id, sku],
  );
  return rows[0]?.inventory;
}

function readRows(text: string) {
  const lines = text.split("\r\n");
  const header = (lines[0] ?? "").replace(/^\uFEFF/, "").split(",");
  const findRow = (sku: string) =>
    lines.findIndex((line) => line.split(",").includes(sku));
  return { lines, header, findRow };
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
    for (const input of inputs) await createProduct(store, input);
    await createProduct(store, {
      status: "active",
      name: "+1 Grip",
      description: null,
      slug: "round-trip-grip",
      options: [
        { name: "-Cut", values: [{ value: "'-) Grip" }, { value: "''=x" }] },
      ],
      variants: [
        {
          name: "'-) Grip",
          sku: "-RT-GRIP-1",
          price: 999,
          inventory: 5,
          optionValues: [0],
        },
        {
          name: "''=x",
          sku: "@RT-GRIP-2",
          price: 999,
          inventory: 6,
          optionValues: [1],
        },
      ],
    });
    const pictured = await createProduct(store, {
      status: "active",
      name: "Round Trip Bearings",
      description: null,
      slug: "round-trip-bearings",
      variants: [{ name: "Default", sku: "RT-BRG", price: 2400, inventory: 9 }],
    });
    for (const url of [
      "https://utfs.io/f/round-trip-bearings.webp",
      "/images/seed/round-trip-bearings.webp",
    ]) {
      await addProductImage(db, store.id, pictured, {
        key: url,
        url,
        width: 800,
        height: 800,
      });
    }

    const before = await snapshotCatalog(store);
    const plans = await importCsv(store, await exportCsv(store));

    assert.equal(plans.length, before.length);
    assert.ok(plans.some((plan) => plan.handle === "classic-deck"));
    assert.deepEqual(
      plans.flatMap((plan) => [
        ...plan.images,
        ...plan.removedVariants,
        ...plan.warnings,
      ]),
      [],
    );
    assert.deepEqual(await snapshotCatalog(store), before);
  });

  test("keeps stock sold after the export and adds the owner's stock edits to it", async () => {
    const store = await getStore("kickflip");
    await createProduct(store, {
      status: "active",
      name: "Stock Deck",
      description: null,
      slug: "stock-deck",
      options: [
        { name: "Width", values: [{ value: "8.0" }, { value: "8.5" }] },
      ],
      variants: [
        {
          name: "8.0",
          sku: "SD-80",
          price: 6000,
          inventory: 10,
          optionValues: [0],
        },
        {
          name: "8.5",
          sku: "SD-85",
          price: 6000,
          inventory: 6,
          optionValues: [1],
        },
      ],
    });
    const text = await exportCsv(store, "stock deck");
    for (const [sku, sold] of [
      ["SD-80", 3],
      ["SD-85", 2],
    ] as const) {
      await client.query(
        "update skateshop.variants set inventory = inventory - $1 where store_id = $2 and sku = $3",
        [sold, store.id, sku],
      );
    }

    const { lines, header, findRow } = readRows(text);
    const index = findRow("SD-80");
    const row = (lines[index] ?? "").split(",");
    row[header.indexOf("Variant Inventory Qty")] = "12";
    lines[index] = row.join(",");
    await importCsv(store, lines.join("\r\n"));

    assert.equal(await getStock(store, "SD-80"), 9);
    assert.equal(await getStock(store, "SD-85"), 4);
  });

  test("adds a variant from a copied row with the row's own stock", async () => {
    const store = await getStore("kickflip");
    await createProduct(store, {
      status: "active",
      name: "Copy Tee",
      description: null,
      slug: "copy-tee",
      options: [{ name: "Size", values: [{ value: "S" }] }],
      variants: [
        {
          name: "S",
          sku: "CT-S",
          price: 2000,
          inventory: 10,
          optionValues: [0],
        },
      ],
    });
    const text = await exportCsv(store, "copy tee");

    const { lines, header, findRow } = readRows(text);
    const row = (lines[findRow("CT-S")] ?? "").split(",");
    const copy = header.map((column, index) =>
      column === "Handle" ||
      column === "Variant Price" ||
      column === "Exported Inventory Qty"
        ? (row[index] ?? "")
        : "",
    );
    copy[header.indexOf("Option1 Value")] = "M";
    copy[header.indexOf("Variant SKU")] = "CT-M";
    copy[header.indexOf("Variant Inventory Qty")] = "15";
    lines.splice(lines.length - 1, 0, copy.join(","));
    await importCsv(store, lines.join("\r\n"));

    assert.equal(await getStock(store, "CT-S"), 10);
    assert.equal(await getStock(store, "CT-M"), 15);
  });
});
