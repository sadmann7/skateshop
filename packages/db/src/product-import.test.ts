import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import { saveProduct } from "./catalog.ts";
import { getOwnerStore } from "./dashboard.ts";
import { findProductImportMatches } from "./product-import.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

describe("findProductImportMatches", () => {
  test("finds the store's products by slug in any locale and by SKU", async () => {
    const kickflip = await getOwnerStore(db, "user_test", "kickflip");
    const rayo = await getOwnerStore(db, "user_test", "rayo");
    assert.ok(kickflip && rayo);

    const saved = await saveProduct(db, kickflip.id, null, {
      status: "active",
      locale: "en",
      name: "Import Match",
      description: null,
      slug: "import-match",
      variants: [
        { name: "Default", sku: "IMPORT-MATCH", price: 100, inventory: 1 },
      ],
      translations: [
        {
          locale: "es",
          name: "Coincidencia",
          description: null,
          slug: "coincidencia",
          variantNames: [null],
        },
      ],
    });
    assert.ok(saved.productId);
    const other = await saveProduct(db, rayo.id, null, {
      status: "active",
      locale: "es",
      name: "Otra",
      description: null,
      slug: "import-other",
      variants: [
        { name: "Default", sku: "IMPORT-OTHER", price: 100, inventory: 1 },
      ],
    });
    assert.ok(other.productId);

    const matches = await findProductImportMatches(
      db,
      kickflip.id,
      ["import-match", "coincidencia", "import-other", "missing"],
      ["IMPORT-MATCH", "IMPORT-OTHER"],
    );
    assert.deepEqual(
      matches.bySlug,
      new Map([
        ["import-match", saved.productId],
        ["coincidencia", saved.productId],
      ]),
    );
    assert.deepEqual(
      matches.bySku,
      new Map([["IMPORT-MATCH", saved.productId]]),
    );
  });
});
