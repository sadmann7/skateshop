import type { InventoryItem } from "@skateshop/db/inventory";

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  applyInventoryResults,
  getInventoryChanges,
  getRowStatus,
  type InventoryRow,
  parseGridPrice,
  parseGridStock,
  toInventoryRows,
} from "./inventory-grid.ts";

const items: InventoryItem[] = [
  {
    id: "v1",
    productId: "p1",
    productName: "Street Truck",
    productStatus: "active",
    name: "139",
    sku: "KF-139",
    price: 2499,
    inventory: 4,
  },
  {
    id: "v2",
    productId: "p1",
    productName: "Street Truck",
    productStatus: "active",
    name: "149",
    sku: null,
    price: 2599,
    inventory: 0,
  },
];

function edit(rows: InventoryRow[], id: string, values: Partial<InventoryRow>) {
  return rows.map((row) => (row.id === id ? { ...row, ...values } : row));
}

describe("toInventoryRows", () => {
  test("shows prices in the currency's main unit", () => {
    const [usd] = toInventoryRows(items, "usd");
    const [jpy] = toInventoryRows(items, "jpy");
    assert.equal(usd?.price, 24.99);
    assert.equal(jpy?.price, 2499);
    assert.ok(usd);
    assert.equal(getRowStatus(usd), "unchanged");
  });
});

describe("parsing pasted cells", () => {
  test("reads prices with symbols and decimal commas", () => {
    assert.equal(parseGridPrice("$24.99", "usd"), 24.99);
    assert.equal(parseGridPrice("24,50 €", "eur"), 24.5);
    assert.equal(parseGridPrice("1,299.00", "usd"), 1299);
    assert.equal(parseGridPrice("free", "usd"), undefined);
    assert.equal(parseGridPrice("-5", "usd"), undefined);
    assert.equal(parseGridPrice("(5.00)", "usd"), undefined);
  });

  test("reads whole stock counts only", () => {
    assert.equal(parseGridStock("12"), 12);
    assert.equal(parseGridStock("1,200"), 1200);
    assert.equal(parseGridStock("-1"), undefined);
    assert.equal(parseGridStock("2.5"), undefined);
  });
});

describe("getInventoryChanges", () => {
  test("sends only what changed, with stock as a change from what was loaded", () => {
    let rows = toInventoryRows(items, "usd");
    rows = edit(rows, "v1", { price: 19.5 });
    rows = edit(rows, "v2", { sku: "  KF-149 ", inventory: 10 });

    assert.deepEqual(getInventoryChanges(rows, "usd"), {
      changes: [
        { variantId: "v1", price: 1950 },
        {
          variantId: "v2",
          sku: "KF-149",
          inventory: { loaded: 0, value: 10 },
        },
      ],
      errors: new Map(),
    });
  });

  test("flags rows that can't be saved as typed", () => {
    let rows = toInventoryRows(items, "usd");
    rows = edit(rows, "v1", { price: null });
    rows = edit(rows, "v2", { inventory: 1.5 });

    const { changes, errors } = getInventoryChanges(rows, "usd");
    assert.deepEqual(changes, []);
    assert.deepEqual([...errors.keys()], ["v1", "v2"]);
  });

  test("clears a SKU to nothing", () => {
    const rows = edit(toInventoryRows(items, "usd"), "v1", { sku: " " });
    assert.deepEqual(getInventoryChanges(rows, "usd").changes, [
      { variantId: "v1", sku: null },
    ]);
  });
});

describe("applyInventoryResults", () => {
  test("takes saved values from the database and keeps failed edits", () => {
    let rows = toInventoryRows(items, "usd");
    rows = edit(rows, "v1", { inventory: 10 });
    rows = edit(rows, "v2", { sku: "KF-139" });

    const next = applyInventoryResults(
      rows,
      [
        { variantId: "v1", sku: "KF-139", price: 2499, inventory: 8 },
        { variantId: "v2", error: "sku-taken" },
      ],
      new Map(),
      "usd",
    );

    assert.equal(next[0]?.inventory, 8);
    assert.ok(next[0] && next[1]);
    assert.equal(getRowStatus(next[0]), "saved");
    assert.equal(next[1]?.sku, "KF-139");
    assert.equal(getRowStatus(next[1]), "error");
    assert.equal(next[1]?.error, "Another variant uses this SKU.");
  });
});
