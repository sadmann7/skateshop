import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  formatPriceInput,
  getProductSlugError,
  parsePrice,
  parseProductForm,
} from "./product-form.ts";

function formData(fields: [string, string][]) {
  const data = new FormData();
  for (const [name, value] of fields) data.append(name, value);
  return data;
}

const variant = (name: string, price: string, inventory = "3", sku = "") =>
  [
    ["variantId", ""],
    ["variantName", name],
    ["variantSku", sku],
    ["variantPrice", price],
    ["variantInventory", inventory],
  ] as [string, string][];

describe("parsePrice", () => {
  test("reads prices in the currency's main unit", () => {
    assert.equal(parsePrice("24.99", "usd"), 2499);
    assert.equal(parsePrice("24.9", "usd"), 2490);
    assert.equal(parsePrice("24", "usd"), 2400);
    assert.equal(parsePrice("1,024.50", "eur"), 102450);
    assert.equal(parsePrice("229", "aed"), 22900);
  });

  test("reads a decimal comma", () => {
    assert.equal(parsePrice("24,99", "eur"), 2499);
    assert.equal(parsePrice("24,9", "eur"), 2490);
    assert.equal(parsePrice("1.024,50", "eur"), 102450);
    assert.equal(parsePrice("1,024", "eur"), 102400);
    assert.equal(parsePrice("1,500", "jpy"), 1500);
  });

  test("uses no decimals for currencies without minor units", () => {
    assert.equal(parsePrice("1500", "jpy"), 1500);
    assert.equal(parsePrice("1500.5", "jpy"), null);
  });

  test("refuses anything that isn't a plain amount", () => {
    for (const value of ["", "-1", "1.999", "abc", "1e3", "$5"]) {
      assert.equal(parsePrice(value, "usd"), null, value);
    }
  });

  test("formats amounts back for the price field", () => {
    assert.equal(formatPriceInput(2499, "usd"), "24.99");
    assert.equal(formatPriceInput(1500, "jpy"), "1500");
  });
});

describe("getProductSlugError", () => {
  test("accepts lowercase words joined by single hyphens", () => {
    assert.equal(getProductSlugError("street-wheels-52mm"), null);
  });

  test("refuses reserved paths and locale codes", () => {
    for (const slug of ["checkout", "cart", "en", "es", "ar"]) {
      assert.equal(getProductSlugError(slug), "That URL is reserved.", slug);
    }
  });

  test("refuses other characters", () => {
    for (const slug of [
      "Deck",
      "two--hyphens",
      "-edge",
      "a/b",
      "tabla clásica",
    ]) {
      assert.ok(getProductSlugError(slug), slug);
    }
  });
});

describe("parseProductForm", () => {
  const options = { currency: "usd", locale: "en" };

  test("returns the product with its variants in order", () => {
    const result = parseProductForm(
      formData([
        ["name", " Street Truck "],
        ["slug", "Street-Truck"],
        ["description", ""],
        ["status", "active"],
        ...variant("139", "24.99", "4", "KF-139"),
        ...variant("149", "25", "0"),
      ]),
      options,
    );
    assert.deepEqual(result, {
      product: {
        status: "active",
        locale: "en",
        name: "Street Truck",
        description: null,
        slug: "street-truck",
        variants: [
          {
            id: undefined,
            loadedInventory: undefined,
            name: "139",
            sku: "KF-139",
            price: 2499,
            inventory: 4,
          },
          {
            id: undefined,
            loadedInventory: undefined,
            name: "149",
            sku: null,
            price: 2500,
            inventory: 0,
          },
        ],
      },
    });
  });

  test("reports each invalid field", () => {
    const result = parseProductForm(
      formData([
        ["name", ""],
        ["slug", "checkout"],
        ["status", "sold"],
        ...variant("", "free", "-2", "SAME"),
        ...variant("Two", "5", "1", "SAME"),
      ]),
      options,
    );
    assert.deepEqual(Object.keys(result.errors ?? {}).sort(), [
      "name",
      "slug",
      "status",
      "variants.0.inventory",
      "variants.0.name",
      "variants.0.price",
      "variants.1.sku",
    ]);
  });

  test("needs at least one variant", () => {
    const result = parseProductForm(
      formData([
        ["name", "Deck"],
        ["slug", "deck"],
        ["status", "draft"],
      ]),
      options,
    );
    assert.deepEqual(result.errors, { variants: "Add at least one variant." });
  });
});
