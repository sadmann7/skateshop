import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  minProductsForSort,
  parseStoreSort,
  sortStoreProducts,
} from "./store-sort.ts";

describe("parseStoreSort", () => {
  test("accepts known sort values and falls back to featured", () => {
    assert.equal(parseStoreSort("featured"), "featured");
    assert.equal(parseStoreSort("newest"), "newest");
    assert.equal(parseStoreSort("price-asc"), "price-asc");
    assert.equal(parseStoreSort("price-desc"), "price-desc");
    assert.equal(parseStoreSort(["price-asc", "newest"]), "price-asc");
    assert.equal(parseStoreSort("unknown"), "featured");
    assert.equal(parseStoreSort(undefined), "featured");
    assert.equal(parseStoreSort(null), "featured");
  });
});

describe("sortStoreProducts", () => {
  const sample = [
    { id: "a", price: 3000, createdAt: 100 },
    { id: "b", price: 1000, createdAt: 300 },
    { id: "c", price: 3000, createdAt: 200 },
    { id: "d", price: 5000, createdAt: 200 },
  ];

  test("preserves input order for featured", () => {
    assert.deepEqual(
      sortStoreProducts(sample, "featured").map((item) => item.id),
      ["a", "b", "c", "d"],
    );
  });

  test("sorts by newest createdAt with stable tie-breaking", () => {
    assert.deepEqual(
      sortStoreProducts(sample, "newest").map((item) => item.id),
      ["b", "c", "d", "a"],
    );
  });

  test("sorts by price ascending and descending with stable tie-breaking", () => {
    assert.deepEqual(
      sortStoreProducts(sample, "price-asc").map((item) => item.id),
      ["b", "a", "c", "d"],
    );
    assert.deepEqual(
      sortStoreProducts(sample, "price-desc").map((item) => item.id),
      ["d", "a", "c", "b"],
    );
  });

  test("shows sort only when more than eight products exist", () => {
    assert.equal(minProductsForSort, 9);
  });
});
