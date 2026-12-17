import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import { getOwnerProduct, saveProduct } from "./catalog.ts";
import { getMemberStore } from "./dashboard.ts";
import {
  findProductImportMatches,
  getImportedHandles,
  saveImportedProduct,
} from "./product-import.ts";
import { variants } from "./schema/index.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

describe("findProductImportMatches", () => {
  test("finds the store's products by slug in any locale and by SKU", async () => {
    const kickflip = await getMemberStore(db, "user_test", "kickflip");
    const rayo = await getMemberStore(db, "user_test", "rayo");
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

describe("saveImportedProduct", () => {
  test("applies a file's stock change once, however often the file is imported", async () => {
    const kickflip = await getMemberStore(db, "user_test", "kickflip");
    assert.ok(kickflip);
    const created = await saveProduct(db, kickflip.id, null, {
      status: "active",
      locale: "en",
      name: "Repeat Deck",
      description: null,
      slug: "repeat-deck",
      variants: [{ name: "Default", sku: "REPEAT", price: 100, inventory: 10 }],
    });
    assert.ok(created.productId);
    const [variant] = created.variants;
    assert.ok(variant);

    await db
      .update(variants)
      .set({ inventory: 8 })
      .where(eq(variants.id, variant.id));
    const item = {
      fileHash: "a".repeat(64),
      handle: "repeat-deck",
      productId: created.productId,
    };
    const input = {
      status: "active" as const,
      locale: "en",
      name: "Repeat Deck",
      description: null,
      slug: "repeat-deck",
      variants: [
        {
          id: variant.id,
          name: "Default",
          sku: "REPEAT",
          price: 100,
          inventory: 15,
          loadedInventory: 10,
        },
      ],
    };

    const first = await saveImportedProduct(db, kickflip.id, item, input);
    assert.equal(first.error, undefined);
    const again = await saveImportedProduct(db, kickflip.id, item, input);
    assert.deepEqual(again, { error: "already-imported" });

    const saved = await getOwnerProduct(
      db,
      kickflip.id,
      created.productId,
      "en",
    );
    assert.equal(saved?.variants[0]?.inventory, 13);
    const imported = await getImportedHandles(db, kickflip.id, item.fileHash);
    assert.deepEqual([...imported.keys()], ["repeat-deck"]);
    assert.equal(
      (await getImportedHandles(db, kickflip.id, "b".repeat(64))).size,
      0,
    );
  });

  test("doesn't record a product whose save fails, so the file can try it again", async () => {
    const kickflip = await getMemberStore(db, "user_test", "kickflip");
    assert.ok(kickflip);
    const taken = await saveProduct(db, kickflip.id, null, {
      status: "active",
      locale: "en",
      name: "Taken",
      description: null,
      slug: "taken-handle",
      variants: [{ name: "Default", sku: null, price: 100, inventory: 1 }],
    });
    assert.ok(taken.productId);

    const fileHash = "c".repeat(64);
    const result = await saveImportedProduct(
      db,
      kickflip.id,
      { fileHash, handle: "taken-handle", productId: null },
      {
        status: "draft",
        locale: "en",
        name: "Clash",
        description: null,
        slug: "taken-handle",
        variants: [{ name: "Default", sku: null, price: 100, inventory: 1 }],
      },
    );
    assert.deepEqual(result, { error: "slug-taken" });
    assert.equal((await getImportedHandles(db, kickflip.id, fileHash)).size, 0);
  });
});
