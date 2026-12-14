import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  formatPriceInput,
  getProductSlugError,
  parsePrice,
  parseProductForm,
  translationField,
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

  test("accepts letters and numbers in any script", () => {
    for (const slug of [
      "لوح-البرق",
      "स्केटबोर्ड-डेक",
      "スケートボード",
      "tabla-clásica",
    ]) {
      assert.equal(getProductSlugError(slug), null, slug);
    }
  });

  test("refuses reserved paths and locale codes", () => {
    for (const slug of ["checkout", "cart", "blog", "en", "es", "ar"]) {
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
      "Доска",
      "لوح--البرق",
      "لوح_البرق",
      "\u0301deck",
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
        seoTitle: null,
        seoDescription: null,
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
        options: [],
        translations: [],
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

describe("parseProductForm translations", () => {
  const options = {
    currency: "usd",
    locale: "en",
    translationLocales: ["en", "es", "ar"],
  };
  const base: [string, string][] = [
    ["name", "Street Truck"],
    ["slug", "street-truck"],
    ["status", "active"],
    ...variant("139", "24.99"),
    ...variant("149", "25"),
  ];

  test("reads each submitted locale, deriving a missing URL from the name", () => {
    const result = parseProductForm(
      formData([
        ...base,
        [translationField("es", "name"), " Eje de calle "],
        [translationField("es", "description"), ""],
        [translationField("es", "slug"), ""],
        [translationField("es", "variantName"), "Ancho 139"],
        [translationField("es", "variantName"), ""],
      ]),
      options,
    );
    assert.deepEqual(result.product?.translations, [
      {
        locale: "es",
        name: "Eje de calle",
        description: null,
        slug: "eje-de-calle",
        seoTitle: null,
        seoDescription: null,
        variantNames: ["Ancho 139", null],
        optionNames: [],
        optionValues: [],
      },
    ]);
  });

  test("saves a URL handle in another script", () => {
    const result = parseProductForm(
      formData([
        ...base.filter(([name]) => name !== "slug"),
        ["slug", "لوح-البرق"],
      ]),
      { ...options, locale: "ar" },
    );
    assert.equal(result.errors, undefined);
    assert.equal(result.product?.slug, "لوح-البرق");
  });

  test("builds the URL from a name in another script", () => {
    const result = parseProductForm(
      formData([...base, [translationField("ar", "name"), "محور الشارع"]]),
      options,
    );
    assert.equal(result.product?.translations?.[0]?.slug, "محور-الشارع");
  });

  test("uses the default URL when the name has no letters or numbers", () => {
    const result = parseProductForm(
      formData([...base, [translationField("ar", "name"), "★ ★ ★"]]),
      options,
    );
    assert.equal(result.product?.translations?.[0]?.slug, "street-truck");
  });

  test("leaves out locales the form didn't send", () => {
    const result = parseProductForm(formData(base), options);
    assert.deepEqual(result.product?.translations, []);
  });

  test("removes a locale that keeps only its URL handle", () => {
    const result = parseProductForm(
      formData([
        ...base,
        [translationField("ar", "name"), ""],
        [translationField("ar", "slug"), "street-truck"],
      ]),
      options,
    );
    assert.equal(result.product?.translations?.[0]?.name, "");
  });

  test("asks for a name when other fields of the locale are filled", () => {
    const result = parseProductForm(
      formData([
        ...base,
        [translationField("es", "name"), ""],
        [translationField("es", "description"), "Forjado."],
      ]),
      options,
    );
    assert.deepEqual(result.errors, {
      [translationField("es", "name")]:
        "Add a name, or clear this language's fields.",
    });
  });
});

describe("parseProductForm search fields", () => {
  const options = {
    currency: "usd",
    locale: "en",
    translationLocales: ["en", "es"],
  };
  const base: [string, string][] = [
    ["name", "Street Truck"],
    ["slug", "street-truck"],
    ["status", "active"],
    ...variant("139", "24.99"),
  ];

  test("reads the search title and description in each locale", () => {
    const result = parseProductForm(
      formData([
        ...base,
        ["seoTitle", " Street Truck for park and street "],
        ["seoDescription", ""],
        [translationField("es", "name"), "Eje de calle"],
        [translationField("es", "seoTitle"), ""],
        [translationField("es", "seoDescription"), "Forjado y ligero."],
      ]),
      options,
    );
    assert.equal(result.product?.seoTitle, "Street Truck for park and street");
    assert.equal(result.product?.seoDescription, null);
    assert.equal(result.product?.translations?.[0]?.seoTitle, null);
    assert.equal(
      result.product?.translations?.[0]?.seoDescription,
      "Forjado y ligero.",
    );
  });

  test("refuses text past the longest it keeps", () => {
    const result = parseProductForm(
      formData([
        ...base,
        ["seoTitle", "a".repeat(121)],
        ["seoDescription", "a".repeat(321)],
      ]),
      options,
    );
    assert.deepEqual(result.errors, {
      seoTitle: "Keep the search title to 120 characters.",
      seoDescription: "Keep the search description to 320 characters.",
    });
  });

  test("asks for a name when only the search fields of a locale are filled", () => {
    const result = parseProductForm(
      formData([
        ...base,
        [translationField("es", "name"), ""],
        [translationField("es", "seoTitle"), "Eje de calle"],
      ]),
      options,
    );
    assert.deepEqual(result.errors, {
      [translationField("es", "name")]:
        "Add a name, or clear this language's fields.",
    });
  });
});

const row = (values: string, price = "40") =>
  [
    ["variantId", ""],
    ["variantValues", values],
    ["variantSku", ""],
    ["variantPrice", price],
    ["variantInventory", "2"],
  ] as [string, string][];

describe("parseProductForm options", () => {
  const settings = {
    currency: "usd",
    locale: "en",
    translationLocales: ["en", "es"],
  };
  const base: [string, string][] = [
    ["name", "Street Wheels"],
    ["slug", "street-wheels"],
    ["status", "draft"],
    ["optionId", ""],
    ["optionName", "Size"],
    ["optionValueId.0", ""],
    ["optionValue.0", "52mm"],
    ["optionValueId.0", ""],
    ["optionValue.0", "54mm"],
  ];

  test("reads options and each variant's values", () => {
    const result = parseProductForm(
      formData([
        ...base,
        ...row("0"),
        ...row("1", "42"),
        [translationField("es", "name"), "Ruedas"],
        [translationField("es", "optionName"), "Tamaño"],
        [`${translationField("es", "optionValue")}.0`, ""],
        [`${translationField("es", "optionValue")}.0`, "54 mm"],
      ]),
      settings,
    );
    assert.deepEqual(result.product?.options, [
      {
        id: undefined,
        name: "Size",
        values: [
          { id: undefined, value: "52mm" },
          { id: undefined, value: "54mm" },
        ],
      },
    ]);
    assert.deepEqual(
      result.product?.variants.map((variant) => variant.optionValues),
      [[0], [1]],
    );
    assert.deepEqual(result.product?.translations?.[0]?.optionNames, [
      "Tamaño",
    ]);
    assert.deepEqual(result.product?.translations?.[0]?.optionValues, [
      [null, "54 mm"],
    ]);
  });

  test("flags empty and repeated option names and values", () => {
    const result = parseProductForm(
      formData([
        ["name", "Street Wheels"],
        ["slug", "street-wheels"],
        ["status", "draft"],
        ["optionId", ""],
        ["optionName", "Size"],
        ["optionValueId.0", ""],
        ["optionValue.0", "52mm"],
        ["optionValueId.0", ""],
        ["optionValue.0", "52MM"],
        ["optionId", ""],
        ["optionName", "size"],
        ["optionId", ""],
        ["optionName", ""],
        ["optionValueId.2", ""],
        ["optionValue.2", ""],
        ...row("0,0,0"),
      ]),
      settings,
    );
    assert.deepEqual(result.errors, {
      "options.0.values.1": "This option already has this value.",
      "options.1.name": "Another option already has this name.",
      "options.1.values": "Add at least one value.",
      "options.2.name": "Name the option, such as Size.",
      "options.2.values.0": "Enter a value, or remove it.",
      variants: "The variants are out of date. Reload the page.",
    });
  });

  test("refuses variants that repeat a combination or point past the values", () => {
    for (const rows of [
      [...row("0"), ...row("0")],
      [...row("2")],
      [...row("0,1")],
    ]) {
      const result = parseProductForm(formData([...base, ...rows]), settings);
      assert.equal(
        result.errors?.variants,
        "The variants are out of date. Reload the page.",
      );
    }
  });
});
