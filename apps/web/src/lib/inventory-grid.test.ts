import type { InventoryItem } from "@skateshop/db/inventory";

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  applyInventoryEdits,
  applyInventoryResults,
  getInventoryChanges,
  getIsRowShown,
  getRowMatchesFilters,
  getRowSaveState,
  getStockLevel,
  type InventoryRow,
  parseGridPrice,
  parseGridStock,
  toInventoryRows,
  untouchSettledRows,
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
  {
    id: "v3",
    productId: "p2",
    productName: "Wax",
    productStatus: "draft",
    name: "Original",
    sku: null,
    price: 800,
    inventory: 3,
  },
];

function edit(rows: InventoryRow[], id: string, values: Partial<InventoryRow>) {
  return rows.map((row) => (row.id === id ? { ...row, ...values } : row));
}

function editStatus(rows: InventoryRow[], id: string, status: unknown) {
  const previousValue = rows.find((row) => row.id === id)?.status;
  return applyInventoryEdits(edit(rows, id, { status: null }), [
    { rowId: id, columnId: "status", previousValue, newValue: status },
  ]);
}

describe("toInventoryRows", () => {
  test("shows prices in the currency's main unit", () => {
    const [usd] = toInventoryRows(items, "usd");
    const [jpy] = toInventoryRows(items, "jpy");
    assert.equal(usd?.price, 24.99);
    assert.equal(jpy?.price, 2499);
    assert.ok(usd);
    assert.equal(getRowSaveState(usd), "unchanged");
  });
});

describe("filters", () => {
  const rows = toInventoryRows(items, "usd", [
    { id: "c1", productIds: ["p1"] },
    { id: "c2", productIds: ["p1", "p2"] },
  ]);

  function shown(filters: { id: string; value: unknown }[]) {
    return rows
      .filter((row) => getRowMatchesFilters(row, filters))
      .map((row) => row.id);
  }

  test("counts stock of 1 to 5 as low and 0 as out", () => {
    assert.deepEqual([0, 1, 5, 6, null].map(getStockLevel), [
      "out",
      "low",
      "low",
      "in",
      null,
    ]);
  });

  test("matches every filter, and any of the values within one", () => {
    assert.deepEqual(shown([{ id: "inventory", value: ["out", "low"] }]), [
      "v1",
      "v2",
      "v3",
    ]);
    assert.deepEqual(
      shown([
        { id: "inventory", value: ["low"] },
        { id: "status", value: ["active"] },
      ]),
      ["v1"],
    );
    assert.deepEqual(shown([{ id: "product", value: ["c1"] }]), ["v1", "v2"]);
    assert.deepEqual(shown([{ id: "product", value: ["c2"] }]), [
      "v1",
      "v2",
      "v3",
    ]);
    assert.deepEqual(shown([{ id: "status", value: [] }]), ["v1", "v2", "v3"]);
  });

  test("keeps rows with unsaved edits or a failed save in view", () => {
    const outOfStock = [{ id: "inventory", value: ["out"] }];
    const edited = edit(rows, "v1", { price: 30 });
    const failed = edit(rows, "v3", {
      error: "Another variant uses this SKU.",
    });

    assert.equal(getIsRowShown(rows[0] as InventoryRow, outOfStock), false);
    assert.equal(getIsRowShown(edited[0] as InventoryRow, outOfStock), true);
    assert.equal(getIsRowShown(failed[2] as InventoryRow, outOfStock), true);
    assert.equal(
      getIsRowShown(
        edit(rows, "v2", { inventory: 8 })[1] as InventoryRow,
        outOfStock,
      ),
      true,
    );
  });

  test("keeps rows still being edited touched when the filters change", () => {
    const touched = rows.map((row) => ({ ...row, isTouched: true }));
    const settled = untouchSettledRows(edit(touched, "v1", { price: 30 }));

    assert.deepEqual(
      settled.map((row) => row.isTouched),
      [true, false, false],
    );
  });

  test("keeps a row in view after its edit is undone", () => {
    const outOfStock = [{ id: "inventory", value: ["out"] }];
    const typed = applyInventoryEdits(edit(rows, "v1", { inventory: 9 }), [
      { rowId: "v1", columnId: "inventory", previousValue: 4, newValue: 9 },
    ]);
    const undone = applyInventoryEdits(edit(typed, "v1", { inventory: 4 }), [
      { rowId: "v1", columnId: "inventory", previousValue: 9, newValue: 4 },
    ]);

    assert.equal(getRowSaveState(undone[0] as InventoryRow), "unchanged");
    assert.equal(getIsRowShown(undone[0] as InventoryRow, outOfStock), true);
  });
});

describe("parsing pasted cells", () => {
  test("rejects malformed prices and stock without joining unrelated digits", () => {
    for (const text of ["1e3", "−5", "1$2", "1/2", "1 2", "1,23,456"]) {
      assert.equal(parseGridPrice(text, "usd"), undefined, text);
    }
    for (const text of ["1,5", "1,,000", "1 2", "1e3"]) {
      assert.equal(parseGridStock(text, 4), undefined, text);
    }
    assert.equal(parseGridPrice("1 234,50 €", "eur"), 1234.5);
    assert.equal(parseGridStock("+ 1 000", 4), 1004);
  });

  test("reads prices with symbols and decimal commas", () => {
    assert.equal(parseGridPrice("$24.99", "usd"), 24.99);
    assert.equal(parseGridPrice("24,50 €", "eur"), 24.5);
    assert.equal(parseGridPrice("1,299.00", "usd"), 1299);
    for (const currency of ["cad", "aud", "nzd", "sgd", "aed"]) {
      const text = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
      }).format(1324.58);
      assert.equal(parseGridPrice(text, currency), 1324.58);
    }
    assert.equal(parseGridPrice("USD 24.50", "eur"), undefined);
    assert.equal(parseGridPrice("free", "usd"), undefined);
    assert.equal(parseGridPrice("-5", "usd"), undefined);
    assert.equal(parseGridPrice("(5.00)", "usd"), undefined);
  });

  test("reads whole stock counts only", () => {
    assert.equal(parseGridStock("12", 4), 12);
    assert.equal(parseGridStock("1,200", 4), 1200);
    assert.equal(parseGridStock("2.5", 4), undefined);
    assert.equal(parseGridStock("+", 4), undefined);
  });

  test("adds to or removes from the cell's stock when the count has a sign", () => {
    assert.equal(parseGridStock("+10", 12), 22);
    assert.equal(parseGridStock("-3", 12), 9);
    assert.equal(parseGridStock("\u22123", 12), 9);
    assert.equal(parseGridStock("+ 1,000", 0), 1000);
    assert.equal(parseGridStock("-3", 2), -1);
    assert.equal(parseGridStock("+10", null), 10);
    assert.equal(parseGridStock("+1", 1_000_000), 1_000_001);
  });
});

describe("applyInventoryEdits", () => {
  test("sets a status edited on one variant on every variant of its product", () => {
    const rows = editStatus(toInventoryRows(items, "usd"), "v2", "draft");
    assert.deepEqual(
      rows.map((row) => [row.status, getRowSaveState(row)]),
      [
        ["draft", "edited"],
        ["draft", "edited"],
        ["draft", "unchanged"],
      ],
    );
  });

  test("keeps the status when a cell is cleared or pasted over with nonsense", () => {
    let rows = toInventoryRows(items, "usd");
    rows = editStatus(rows, "v1", null);
    rows = editStatus(rows, "v3", "archived");
    assert.deepEqual(
      rows.map((row) => row.status),
      ["active", "active", "draft"],
    );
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
      statusChanges: [],
      errors: new Map(),
    });
  });

  test("sends a product's status once, not with each of its variants", () => {
    let rows = toInventoryRows(items, "usd");
    rows = editStatus(rows, "v1", "draft");
    rows = edit(rows, "v2", { inventory: 5 });

    assert.deepEqual(
      rows.map((row) => row.status),
      ["draft", "draft", "draft"],
    );
    assert.deepEqual(getInventoryChanges(rows, "usd"), {
      changes: [{ variantId: "v2", inventory: { loaded: 0, value: 5 } }],
      statusChanges: [{ productId: "p1", status: "draft" }],
      errors: new Map(),
    });
  });

  test("flags stock typed past the limit instead of dropping it", () => {
    let rows = toInventoryRows(items, "usd");
    rows = edit(rows, "v1", {
      inventory: parseGridStock("1500000", 4),
    });
    assert.equal(
      getInventoryChanges(rows, "usd").errors.get("v1"),
      "Enter stock as a whole number, 0 or more.",
    );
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
      {
        results: [
          { variantId: "v1", sku: "KF-139", price: 2499, inventory: 8 },
          { variantId: "v2", error: "sku-taken" },
        ],
        statusResults: [],
        errors: new Map(),
      },
      "usd",
    );

    assert.equal(next[0]?.inventory, 8);
    assert.ok(next[0] && next[1]);
    assert.equal(getRowSaveState(next[0]), "changed");
    assert.equal(next[1]?.sku, "KF-139");
    assert.equal(getRowSaveState(next[1]), "error");
    assert.equal(next[1]?.error, "Another variant uses this SKU.");
  });

  test("tells when stock saved at a number other than the one typed", () => {
    let rows = toInventoryRows(items, "usd");
    rows = edit(rows, "v1", { inventory: 2 });
    rows = edit(rows, "v3", { inventory: 5, price: 9 });
    rows = edit(rows, "v2", { price: 30 });

    const next = applyInventoryResults(
      rows,
      {
        results: [
          { variantId: "v1", sku: "KF-139", price: 2499, inventory: 7 },
          { variantId: "v2", sku: null, price: 3000, inventory: 1 },
          { variantId: "v3", sku: null, price: 900, inventory: 5 },
        ],
        statusResults: [],
        errors: new Map(),
      },
      "usd",
    );

    assert.deepEqual(
      next.map((row) => [row.inventory, getRowSaveState(row), row.notice]),
      [
        [7, "changed", "Stock changed to 7 while you edited."],
        [1, "saved", null],
        [5, "saved", null],
      ],
    );
    assert.ok(next[0]);
    const [edited] = applyInventoryEdits(edit(next, "v1", { inventory: 8 }), [
      { rowId: "v1", columnId: "inventory", previousValue: 7, newValue: 8 },
    ]);
    assert.equal(edited?.notice, null);
    const [resaved] = applyInventoryResults(
      next,
      { results: [], statusResults: [], errors: new Map() },
      "usd",
    );
    assert.equal(resaved?.notice, null);
  });

  test("marks every row of a product saved once its status saves", () => {
    let rows = toInventoryRows(items, "usd");
    rows = editStatus(rows, "v3", "active");
    rows = editStatus(rows, "v2", "draft");

    const next = applyInventoryResults(
      rows,
      {
        results: [],
        statusResults: [
          { productId: "p2", status: "active" },
          { productId: "p1", error: "not-found" },
        ],
        errors: new Map(),
      },
      "usd",
    );

    assert.deepEqual(
      next.map((row) => getRowSaveState(row)),
      ["error", "error", "saved"],
    );
    assert.equal(next[2]?.saved.status, "active");
    assert.equal(next[0]?.saved.status, "active");
  });

  test("keeps the stock it saved when the product's status fails, so a retry doesn't add it again", () => {
    let rows = toInventoryRows(items, "usd");
    rows = editStatus(rows, "v1", "draft");
    rows = edit(rows, "v1", { inventory: 9 });

    const [first, second] = applyInventoryResults(
      rows,
      {
        results: [
          { variantId: "v1", sku: "KF-139", price: 2499, inventory: 9 },
        ],
        statusResults: [{ productId: "p1", error: "not-found" }],
        errors: new Map(),
      },
      "usd",
    );

    assert.equal(first?.saved.inventory, 9);
    assert.deepEqual([first?.status, second?.status], ["draft", "draft"]);
    assert.equal(first?.error, "This product was archived or removed. Reload.");
    assert.ok(first);
    assert.deepEqual(getInventoryChanges([first], "usd").changes, []);
  });
});
