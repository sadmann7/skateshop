import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { textToHtml } from "./csv-export.ts";
import { maxVariants } from "./product-form.ts";
import {
  decodeImportFile,
  type ExistingProduct,
  getImportNotices,
  htmlToText,
  planProductImport,
  readProductImport,
} from "./product-import.ts";

const shopifyHeader = [
  "Handle",
  "Title",
  "Body (HTML)",
  "Vendor",
  "Published",
  "Option1 Name",
  "Option1 Value",
  "Option2 Name",
  "Option2 Value",
  "Option3 Name",
  "Option3 Value",
  "Variant SKU",
  "Variant Inventory Qty",
  "Variant Price",
  "Variant Compare At Price",
  "Image Src",
  "Image Position",
  "Variant Image",
  "Status",
];

function shopifyRow(values: Partial<Record<string, string>>) {
  return shopifyHeader.map((name) => values[name] ?? "");
}

function toCsv(header: string[], rows: string[][]) {
  return [header, ...rows]
    .map((row) =>
      row
        .map((cell) =>
          /[",\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell,
        )
        .join(","),
    )
    .join("\r\n");
}

const shopifyCsv = toCsv(shopifyHeader, [
  shopifyRow({
    Handle: "street-wheels",
    Title: "Street Wheels",
    "Body (HTML)": "<p>Fast &amp; smooth.</p><p>Set of 4</p>",
    Vendor: "Kickflip",
    Published: "TRUE",
    "Option1 Name": "Size",
    "Option1 Value": "52mm",
    "Option2 Name": "Hardness",
    "Option2 Value": "99A",
    "Variant SKU": "WHL-52-99",
    "Variant Inventory Qty": "12",
    "Variant Price": "34.00",
    "Image Src": "https://cdn.shopify.com/wheels-1.jpg",
    "Image Position": "1",
    Status: "active",
  }),
  shopifyRow({
    Handle: "street-wheels",
    "Option1 Value": "54mm",
    "Option2 Value": "99A",
    "Variant SKU": "WHL-54-99",
    "Variant Inventory Qty": "0",
    "Variant Price": "36.00",
    "Image Src": "https://cdn.shopify.com/wheels-2.jpg",
    "Image Position": "2",
  }),
  shopifyRow({
    Handle: "street-wheels",
    "Image Src": "https://cdn.shopify.com/wheels-3.jpg",
    "Image Position": "3",
  }),
  shopifyRow({
    Handle: "grip-tape",
    Title: "Grip Tape",
    Published: "FALSE",
    "Option1 Name": "Title",
    "Option1 Value": "Default Title",
    "Variant SKU": "GRIP",
    "Variant Inventory Qty": "40",
    "Variant Price": "9.5",
    Status: "draft",
  }),
]);

describe("htmlToText", () => {
  test("keeps paragraphs and line breaks and decodes entities", () => {
    assert.equal(
      htmlToText(
        "<p>Fast &amp; smooth.</p><p>Set of 4<br>Made&nbsp;in &#x50;ortugal</p>",
      ),
      "Fast & smooth.\nSet of 4\nMade in Portugal",
    );
    assert.equal(htmlToText("a &#99999999; b"), "a &#99999999; b");
  });
});

describe("readProductImport", () => {
  test("reads Shopify's export, grouping variant and image rows by handle", () => {
    const { products, errors } = readProductImport(shopifyCsv, "usd", "en");
    assert.deepEqual(errors, []);
    assert.equal(products.length, 2);

    const [wheels, grip] = products;
    assert.deepEqual(wheels, {
      handle: "street-wheels",
      name: "Street Wheels",
      description: "Fast & smooth.\nSet of 4",
      seoTitle: undefined,
      seoDescription: undefined,
      status: "active",
      isUnpublished: false,
      hasLostFormatting: false,
      options: [
        { name: "Size", values: ["52mm", "54mm"] },
        { name: "Hardness", values: ["99A"] },
      ],
      variants: [
        {
          row: 2,
          sku: "WHL-52-99",
          name: null,
          price: 3400,
          inventory: 12,
          exportedInventory: null,
          values: ["52mm", "99A"],
        },
        {
          row: 3,
          sku: "WHL-54-99",
          name: null,
          price: 3600,
          inventory: 0,
          exportedInventory: null,
          values: ["54mm", "99A"],
        },
      ],
      images: [
        "https://cdn.shopify.com/wheels-1.jpg",
        "https://cdn.shopify.com/wheels-2.jpg",
        "https://cdn.shopify.com/wheels-3.jpg",
      ],
      hasOptionColumns: true,
      hasSkuColumn: true,
      rows: [2, 3, 4],
      errors: [],
      warnings: [],
    });
    assert.equal(grip?.status, "draft");
    assert.deepEqual(grip?.options, []);
    assert.deepEqual(
      grip?.variants.map((variant) => variant.price),
      [950],
    );
  });

  test("keeps handles and titles in other scripts", () => {
    const { products, errors } = readProductImport(
      "Handle,Title,Price\nلوح-البرق,لوح البرق,49\n,عجلات الشارع 54,30\nStreet-Truck,Truck,20\n",
      "sar",
      "ar",
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(
      products.map((product) => [product.handle, product.errors]),
      [
        ["لوح-البرق", []],
        ["عجلات-الشارع-54", []],
        ["street-truck", []],
      ],
    );
  });

  test("reads a simple file without handles or options", () => {
    const { products, errors } = readProductImport(
      "Name,Price,SKU\nClassic Deck,49.99,DECK-1\n",
      "eur",
      "en",
    );
    assert.deepEqual(errors, []);
    assert.equal(products[0]?.handle, "classic-deck");
    assert.equal(products[0]?.status, null);
    assert.equal(products[0]?.description, undefined);
    assert.deepEqual(products[0]?.variants[0], {
      row: 2,
      sku: "DECK-1",
      name: null,
      price: 4999,
      inventory: null,
      exportedInventory: null,
      values: [],
    });
  });

  test("reports each problem with its row", () => {
    const { products } = readProductImport(
      toCsv(
        [
          "Handle",
          "Title",
          "Option1 Name",
          "Option1 Value",
          "Variant SKU",
          "Variant Price",
          "Variant Inventory Qty",
          "Image Src",
          "Status",
        ],
        [
          ["Bad Handle!", "Bad", "", "", "", "5", "", "", ""],
          [
            "tees",
            "Tee",
            "Size",
            "M",
            "TEE",
            "free",
            "lots",
            "ftp://x/y.png",
            "live",
          ],
          ["tees", "", "", "", "TEE", "20", "3", "", ""],
          ["caps", "Cap", "Size", "", "", "10", "", "", ""],
        ],
      ),
      "usd",
      "en",
    );
    assert.deepEqual(
      products.map((product) => product.errors),
      [
        [
          {
            row: 2,
            message:
              "Use lowercase letters and numbers in any language, joined by single hyphens.",
          },
        ],
        [
          { row: 3, message: "Enter stock as a whole number." },
          { row: 3, message: "Use active, draft or archived for the status." },
          { row: 3, message: "Use an image link that starts with https://." },
          { row: 3, message: "Enter a price, such as 24.99." },
          { row: 4, message: "Fill in Size." },
          { row: 4, message: "Another row already uses SKU TEE." },
        ],
        [{ row: 5, message: "Fill in Size." }],
      ],
    );
  });

  test("imports Shopify's negative stock as 0", () => {
    const [product] = readProductImport(
      "Handle,Title,Variant Price,Variant Inventory Qty\ndeck,Deck,50,-2\n",
      "usd",
      "en",
    ).products;
    assert.deepEqual(product?.errors, []);
    assert.equal(product?.variants[0]?.inventory, 0);
    assert.deepEqual(product?.warnings, ["Negative stock is imported as 0."]);
  });

  test("reads option values from their own column when an option is skipped", () => {
    const [product] = readProductImport(
      "Handle,Title,Option1 Name,Option1 Value,Option2 Name,Option2 Value,Option3 Name,Option3 Value,Variant Price\ntee,Tee,Size,M,,,Color,Red,20\ntee,,,L,,,,Blue,20\n",
      "usd",
      "en",
    ).products;
    assert.deepEqual(product?.errors, []);
    assert.deepEqual(product?.options, [
      { name: "Size", values: ["M", "L"] },
      { name: "Color", values: ["Red", "Blue"] },
    ]);
  });

  test("reads option columns when the file has no Option1", () => {
    const [product] = readProductImport(
      "Handle,Title,Option2 Name,Option2 Value,Variant Price\ntee,Tee,Size,M,20\ntee,,,L,20\n",
      "usd",
      "en",
    ).products;
    assert.equal(product?.hasOptionColumns, true);
    assert.deepEqual(product?.errors, []);
    assert.deepEqual(product?.options, [{ name: "Size", values: ["M", "L"] }]);
  });

  test("rejects two options with the same name", () => {
    const [product] = readProductImport(
      "Handle,Title,Option1 Name,Option1 Value,Option2 Name,Option2 Value,Variant Price\ntee,Tee,Size,M,size,L,20\n",
      "usd",
      "en",
    ).products;
    assert.deepEqual(product?.errors, [
      { row: 2, message: "Give each option a different name." },
    ]);
  });

  test("asks for the columns it can't do without", () => {
    assert.deepEqual(
      readProductImport("SKU,Stock\nA,1\n", "usd", "en").errors,
      [
        { row: 1, message: "Add a Handle or Title column." },
        { row: 1, message: "Add a Variant Price or Price column." },
      ],
    );
  });
});

describe("planProductImport", () => {
  const existing: ExistingProduct = {
    id: "11111111-1111-4111-8111-111111111111",
    status: "active",
    name: "Street Wheels",
    description: "Old description",
    slug: "street-wheels",
    variants: [
      {
        id: "22222222-2222-4222-8222-222222222222",
        name: "52MM",
        sku: "WHL-52-99",
        price: 3000,
        inventory: 5,
        optionValueIds: ["55555555-5555-4555-8555-555555555555"],
        isOrdered: true,
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        name: "56mm",
        sku: null,
        price: 3200,
        inventory: 2,
        optionValueIds: ["77777777-7777-4777-8777-777777777777"],
        isOrdered: false,
      },
    ],
    options: [
      {
        id: "44444444-4444-4444-8444-444444444444",
        name: "size",
        values: [
          { id: "55555555-5555-4555-8555-555555555555", value: "52MM" },
          { id: "77777777-7777-4777-8777-777777777777", value: "56mm" },
        ],
      },
    ],
    images: [
      { url: "https://utfs.io/f/street-wheels.jpg" },
      { url: "/images/seed/wheels.webp" },
    ],
  };

  test("updates the product a handle matches, keeping its IDs, URL and loaded stock", () => {
    const { products } = readProductImport(shopifyCsv, "usd", "en");
    const [wheels, grip] = planProductImport(
      products,
      {
        bySlug: new Map([["street-wheels", existing.id]]),
        bySku: new Map([["WHL-52-99", existing.id]]),
      },
      new Map([[existing.id, existing]]),
      "en",
    );

    assert.equal(wheels?.action, "update");
    assert.equal(wheels?.productId, existing.id);
    assert.deepEqual(wheels?.errors, []);
    assert.deepEqual(wheels?.removedVariants, ["56mm"]);
    assert.deepEqual(wheels?.images, []);
    assert.deepEqual(wheels?.warnings, [
      "Images aren't copied since the product already has some.",
    ]);
    assert.equal(wheels?.input.slug, "street-wheels");
    assert.equal(wheels?.input.options?.[0]?.id, existing.options[0]?.id);
    assert.equal(
      wheels?.input.options?.[0]?.values[0]?.id,
      existing.options[0]?.values[0]?.id,
    );
    assert.deepEqual(wheels?.input.variants[0], {
      id: existing.variants[0]?.id,
      name: "52mm / 99A",
      sku: "WHL-52-99",
      price: 3400,
      inventory: 12,
      loadedInventory: 5,
      optionValues: [0, 0],
    });
    assert.equal(wheels?.input.variants[1]?.id, undefined);

    assert.equal(grip?.action, "create");
    assert.equal(grip?.input.variants[0]?.name, "Default");
    assert.equal(grip?.input.status, "draft");
    assert.deepEqual(grip?.images, []);
  });

  test("matches by SKU when the handle is new, keeping what the file leaves out", () => {
    const { products } = readProductImport(
      "Handle,Title,Variant SKU,Variant Price\nnew-wheels,Wheels,WHL-52-99,30\n",
      "usd",
      "en",
    );
    const [plan] = planProductImport(
      products,
      { bySlug: new Map(), bySku: new Map([["WHL-52-99", existing.id]]) },
      new Map([[existing.id, existing]]),
      "en",
    );
    assert.equal(plan?.action, "update");
    assert.equal(plan?.input.slug, "street-wheels");
    assert.equal(plan?.input.status, "active");
    assert.equal(plan?.input.description, "Old description");
    assert.deepEqual(plan?.errors, []);
    assert.deepEqual(plan?.removedVariants, []);
    assert.deepEqual(plan?.input.options, [
      {
        id: existing.options[0]?.id,
        name: "size",
        values: [
          { id: "55555555-5555-4555-8555-555555555555", value: "52MM" },
          { id: "77777777-7777-4777-8777-777777777777", value: "56mm" },
        ],
      },
    ]);
    assert.deepEqual(plan?.input.variants, [
      {
        id: existing.variants[0]?.id,
        name: "52MM",
        sku: "WHL-52-99",
        price: 3000,
        inventory: 5,
        loadedInventory: 5,
        optionValues: [0],
      },
      {
        id: existing.variants[1]?.id,
        name: "56mm",
        sku: null,
        price: 3200,
        inventory: 2,
        loadedInventory: 2,
        optionValues: [1],
      },
    ]);
  });

  test("keeps SKUs when the file has no SKU column", () => {
    const { products } = readProductImport(
      "Handle,Title,Option1 Name,Option1 Value,Variant Price\nstreet-wheels,Wheels,Size,52mm,31\nstreet-wheels,,,56mm,33\n",
      "usd",
      "en",
    );
    const [plan] = planProductImport(
      products,
      { bySlug: new Map([["street-wheels", existing.id]]), bySku: new Map() },
      new Map([[existing.id, existing]]),
      "en",
    );
    assert.deepEqual(
      plan?.input.variants.map(({ id, sku, price }) => ({ id, sku, price })),
      [
        { id: existing.variants[0]?.id, sku: "WHL-52-99", price: 3100 },
        { id: existing.variants[1]?.id, sku: null, price: 3300 },
      ],
    );
    assert.deepEqual(plan?.removedVariants, []);
  });

  test("asks for a SKU or options for rows it can't match without option columns", () => {
    const { products } = readProductImport(
      "Handle,Title,Variant SKU,Variant Price\nstreet-wheels,Wheels,WHL-NEW,30\nstreet-wheels,,WHL-52-99,31\n",
      "usd",
      "en",
    );
    const [plan] = planProductImport(
      products,
      { bySlug: new Map([["street-wheels", existing.id]]), bySku: new Map() },
      new Map([[existing.id, existing]]),
      "en",
    );
    assert.deepEqual(plan?.errors, [
      {
        row: 2,
        message:
          "No variant of this product has SKU WHL-NEW. Add option columns to add variants.",
      },
    ]);
  });

  test("flags a SKU that belongs to another product", () => {
    const { products } = readProductImport(
      "Handle,Title,Variant SKU,Variant Price\ncaps,Cap,WHL-52-99,30\n",
      "usd",
      "en",
    );
    const [plan] = planProductImport(
      products,
      {
        bySlug: new Map([["caps", "66666666-6666-4666-8666-666666666666"]]),
        bySku: new Map([["WHL-52-99", existing.id]]),
      },
      new Map(),
      "en",
    );
    assert.deepEqual(plan?.errors, [
      { row: 2, message: "SKU WHL-52-99 belongs to another product." },
    ]);
  });

  test("updates a product without options by SKU from a file that has option columns", () => {
    const deck: ExistingProduct = {
      id: "88888888-8888-4888-8888-888888888888",
      status: "active",
      name: "Classic Deck",
      description: null,
      slug: "classic-deck",
      variants: [
        {
          id: "99999999-9999-4999-8999-999999999991",
          name: '8.0"',
          sku: "DECK-80",
          price: 5999,
          inventory: 12,
          optionValueIds: [],
          isOrdered: true,
        },
        {
          id: "99999999-9999-4999-8999-999999999992",
          name: '8.25"',
          sku: "DECK-825",
          price: 5999,
          inventory: 8,
          optionValueIds: [],
          isOrdered: false,
        },
      ],
      options: [],
      images: [],
    };
    const { products, errors } = readProductImport(
      toCsv(shopifyHeader, [
        shopifyRow({
          Handle: "classic-deck",
          Title: "Classic Deck",
          "Variant SKU": "DECK-80",
          "Variant Price": "59.99",
        }),
        shopifyRow({
          Handle: "classic-deck",
          "Variant SKU": "DECK-825",
          "Variant Price": "61.99",
        }),
      ]),
      "usd",
      "en",
    );
    assert.deepEqual(errors, []);
    const [plan] = planProductImport(
      products,
      { bySlug: new Map([["classic-deck", deck.id]]), bySku: new Map() },
      new Map([[deck.id, deck]]),
      "en",
    );
    assert.deepEqual(plan?.errors, []);
    assert.deepEqual(plan?.input.options, []);
    assert.deepEqual(
      plan?.input.variants.map(({ id, name, price }) => ({ id, name, price })),
      [
        { id: deck.variants[0]?.id, name: '8.0"', price: 5999 },
        { id: deck.variants[1]?.id, name: '8.25"', price: 6199 },
      ],
    );
  });

  test("matches variants without options or SKUs by their variant name", () => {
    const deck: ExistingProduct = {
      id: "88888888-8888-4888-8888-888888888888",
      status: "active",
      name: "Classic Deck",
      description: null,
      slug: "classic-deck",
      variants: [
        {
          id: "99999999-9999-4999-8999-999999999991",
          name: "Small",
          sku: null,
          price: 5999,
          inventory: 12,
          optionValueIds: [],
          isOrdered: true,
        },
        {
          id: "99999999-9999-4999-8999-999999999992",
          name: "Large",
          sku: null,
          price: 5999,
          inventory: 8,
          optionValueIds: [],
          isOrdered: false,
        },
      ],
      options: [],
      images: [],
    };
    const { products, errors } = readProductImport(
      "Handle,Title,Variant Name,Variant SKU,Variant Price,Variant Inventory Qty\n" +
        "classic-deck,Classic Deck,large,,62.99,8\n" +
        "classic-deck,,Small,,59.99,12\n" +
        "classic-deck,,Medium,,60.99,5\n",
      "usd",
      "en",
    );
    assert.deepEqual(errors, []);
    const [plan] = planProductImport(
      products,
      { bySlug: new Map([["classic-deck", deck.id]]), bySku: new Map() },
      new Map([[deck.id, deck]]),
      "en",
    );
    assert.deepEqual(plan?.errors, []);
    assert.deepEqual(plan?.removedVariants, []);
    assert.deepEqual(
      plan?.input.variants.map(({ id, name, price, inventory }) => ({
        id,
        name,
        price,
        inventory,
      })),
      [
        { id: deck.variants[0]?.id, name: "Small", price: 5999, inventory: 12 },
        { id: deck.variants[1]?.id, name: "large", price: 6299, inventory: 8 },
        { id: undefined, name: "Medium", price: 6099, inventory: 5 },
      ],
    );
  });

  test("adds a named row that matches no variant, keeping the stock change of the one it matches", () => {
    const beanie: ExistingProduct = {
      id: "77777777-7777-4777-8777-777777777777",
      status: "active",
      name: "Beanie",
      description: null,
      slug: "beanie",
      variants: [
        {
          id: "77777777-7777-4777-8777-777777777771",
          name: "Black",
          sku: null,
          price: 2000,
          inventory: 10,
          optionValueIds: [],
          isOrdered: true,
        },
      ],
      options: [],
      images: [],
    };
    const plan = (csv: string) =>
      planProductImport(
        readProductImport(csv, "usd", "en").products,
        { bySlug: new Map([["beanie", beanie.id]]), bySku: new Map() },
        new Map([[beanie.id, beanie]]),
        "en",
      )[0];
    const header =
      "Handle,Title,Variant Name,Variant Price,Variant Inventory Qty,Exported Inventory Qty\n";
    const variants = (csv: string) =>
      plan(header + csv)?.input.variants.map(
        ({ id, name, inventory, loadedInventory }) => ({
          id,
          name,
          inventory,
          loadedInventory,
        }),
      );

    assert.deepEqual(variants("beanie,Beanie,Grey,21,5,4\n"), [
      {
        id: beanie.variants[0]?.id,
        name: "Black",
        inventory: 10,
        loadedInventory: 10,
      },
      { id: undefined, name: "Grey", inventory: 5, loadedInventory: undefined },
    ]);
    assert.deepEqual(
      variants("beanie,Beanie,Black,20,11,12\nbeanie,,Grey,21,5,4\n"),
      [
        {
          id: beanie.variants[0]?.id,
          name: "Black",
          inventory: 11,
          loadedInventory: 12,
        },
        {
          id: undefined,
          name: "Grey",
          inventory: 5,
          loadedInventory: undefined,
        },
      ],
    );
  });

  test("creates a product without options from rows with different variant names", () => {
    const { products } = readProductImport(
      "Handle,Title,Variant Name,Variant Price\nbeanie,Beanie,Black,20\nbeanie,,Grey,21\n",
      "usd",
      "en",
    );
    const [plan] = planProductImport(
      products,
      { bySlug: new Map(), bySku: new Map() },
      new Map(),
      "en",
    );
    assert.deepEqual(plan?.errors, []);
    assert.deepEqual(
      plan?.input.variants.map(({ name, price }) => ({ name, price })),
      [
        { name: "Black", price: 2000 },
        { name: "Grey", price: 2100 },
      ],
    );
  });

  test("keeps an existing product within the variant limit when named rows add variants", () => {
    const socks: ExistingProduct = {
      id: "55555555-5555-4555-8555-555555555555",
      status: "active",
      name: "Socks",
      description: null,
      slug: "socks",
      variants: Array.from({ length: maxVariants - 1 }, (_, index) => ({
        id: `55555555-5555-4555-8555-${String(index).padStart(12, "0")}`,
        name: `Pair ${index}`,
        sku: null,
        price: 900,
        inventory: 1,
        optionValueIds: [],
        isOrdered: false,
      })),
      options: [],
      images: [],
    };
    const { products } = readProductImport(
      "Handle,Title,Variant Name,Variant Price\nsocks,Socks,New A,9\nsocks,,New B,9\n",
      "usd",
      "en",
    );
    const [plan] = planProductImport(
      products,
      { bySlug: new Map([["socks", socks.id]]), bySku: new Map() },
      new Map([[socks.id, socks]]),
      "en",
    );
    assert.deepEqual(plan?.errors, [
      { row: 2, message: `Keep it to ${maxVariants} variants.` },
    ]);
  });

  test("asks a new product to name every variant when only some rows have a name", () => {
    const { products } = readProductImport(
      "Handle,Title,Variant Name,Variant Price\nbeanie,Beanie,Black,20\nbeanie,,,21\n",
      "usd",
      "en",
    );
    const [plan] = planProductImport(
      products,
      { bySlug: new Map(), bySku: new Map() },
      new Map(),
      "en",
    );
    assert.deepEqual(plan?.errors, [
      {
        row: 3,
        message:
          "Give each variant of this product a variant name or option values.",
      },
    ]);
  });

  test("flags two rows of a product with the same variant name", () => {
    const { products } = readProductImport(
      "Handle,Title,Variant Name,Variant Price\nbeanie,Beanie,Black,20\nbeanie,,black,21\n",
      "usd",
      "en",
    );
    assert.deepEqual(products[0]?.errors, [
      {
        row: 3,
        message: "Another row of this product has the same variant name.",
      },
    ]);
  });

  test("saves the stock change since the export, keeping sales made after it", () => {
    const plan = (csv: string) =>
      planProductImport(
        readProductImport(csv, "usd", "en").products,
        { bySlug: new Map([["street-wheels", existing.id]]), bySku: new Map() },
        new Map([[existing.id, existing]]),
        "en",
      )[0]?.input.variants.find((variant) => variant.sku === "WHL-52-99");

    const unchanged = plan(
      "Handle,Title,Variant SKU,Variant Price,Variant Inventory Qty,Exported Inventory Qty\nstreet-wheels,Street Wheels,WHL-52-99,30,8,8\n",
    );
    assert.equal(existing.variants[0]?.inventory, 5);
    assert.equal(unchanged?.inventory, 8);
    assert.equal(unchanged?.loadedInventory, 8);

    const restocked = plan(
      "Handle,Title,Variant SKU,Variant Price,Variant Inventory Qty,Exported Inventory Qty\nstreet-wheels,Street Wheels,WHL-52-99,30,10,8\n",
    );
    assert.equal(
      (restocked?.inventory ?? 0) - (restocked?.loadedInventory ?? 0),
      2,
    );

    const again = plan(
      "Handle,Title,Variant SKU,Variant Price,Variant Inventory Qty,Exported Inventory Qty\nstreet-wheels,Street Wheels,WHL-52-99,30,5,3\n",
    );
    assert.equal(again?.inventory, 5);
    assert.equal(again?.loadedInventory, 5);

    const lowered = plan(
      "Handle,Title,Variant SKU,Variant Price,Variant Inventory Qty,Exported Inventory Qty\nstreet-wheels,Street Wheels,WHL-52-99,30,0,8\n",
    );
    assert.equal(lowered?.inventory, 0);
    assert.equal(lowered?.loadedInventory, 5);

    const warningsFor = (csv: string) =>
      planProductImport(
        readProductImport(csv, "usd", "en").products,
        { bySlug: new Map([["street-wheels", existing.id]]), bySku: new Map() },
        new Map([[existing.id, existing]]),
        "en",
      )[0]?.warnings ?? [];
    assert.equal(
      warningsFor(
        "Handle,Title,Variant SKU,Variant Price,Variant Inventory Qty,Exported Inventory Qty\nstreet-wheels,Street Wheels,WHL-52-99,30,10,8\n",
      ).filter((warning) => warning.startsWith("Stock changed")).length,
      1,
    );
    assert.equal(
      warningsFor(
        "Handle,Title,Variant SKU,Variant Price,Variant Inventory Qty,Exported Inventory Qty\nstreet-wheels,Street Wheels,WHL-52-99,30,8,8\n",
      ).filter((warning) => warning.startsWith("Stock changed")).length,
      0,
    );

    const withoutColumn = plan(
      "Handle,Title,Variant SKU,Variant Price,Variant Inventory Qty\nstreet-wheels,Street Wheels,WHL-52-99,30,8\n",
    );
    assert.equal(withoutColumn?.loadedInventory, 5);
  });

  test("saves a new variant's own stock, ignoring its exported stock", () => {
    const { products } = readProductImport(
      "Handle,Title,Option1 Name,Option1 Value,Variant SKU,Variant Price,Variant Inventory Qty,Exported Inventory Qty\nstreet-wheels,Street Wheels,size,52MM,WHL-52-99,30,5,5\nstreet-wheels,,,60mm,WHL-60,32,7,3\n",
      "usd",
      "en",
    );
    const [plan] = planProductImport(
      products,
      { bySlug: new Map([["street-wheels", existing.id]]), bySku: new Map() },
      new Map([[existing.id, existing]]),
      "en",
    );
    const added = plan?.input.variants.find(
      (variant) => variant.sku === "WHL-60",
    );
    assert.equal(added?.id, undefined);
    assert.equal(added?.inventory, 7);
    assert.equal(added?.loadedInventory, undefined);
  });

  test("stays quiet about images when the file lists the product's own", () => {
    const { products } = readProductImport(
      "Handle,Title,Variant SKU,Variant Price,Image Src\nstreet-wheels,Street Wheels,WHL-52-99,30,https://utfs.io/f/street-wheels.jpg\nstreet-wheels,,,,https://shop.test/images/seed/wheels.webp\n",
      "usd",
      "en",
    );
    const [plan] = planProductImport(
      products,
      { bySlug: new Map([["street-wheels", existing.id]]), bySku: new Map() },
      new Map([[existing.id, existing]]),
      "en",
    );
    assert.deepEqual(plan?.warnings, []);
    assert.deepEqual(plan?.images, []);
  });
});

describe("readProductImport formula escapes", () => {
  test("drops the quote an export puts before text that starts like a formula", () => {
    const { products } = readProductImport(
      "Handle,Title,Body (HTML),Price\nplus-grip,'+1 Grip,'=not a formula,9\nquote-deck,'Tis Deck,'- dash,9\nwink-grip,''-) Grip,,9\n",
      "usd",
      "en",
    );
    assert.equal(products[0]?.name, "+1 Grip");
    assert.equal(products[0]?.description, "=not a formula");
    assert.equal(products[1]?.name, "'Tis Deck");
    assert.equal(products[1]?.description, "- dash");
    assert.equal(products[2]?.name, "'-) Grip");
  });
});

describe("decodeImportFile", () => {
  test("reads a Windows-1252 file, as Excel on Windows saves it, and says so", () => {
    const bytes = new Uint8Array([
      ...new TextEncoder().encode("Handle,Title,Price\r\ncafe-deck,Caf"),
      0xe9,
      ...new TextEncoder().encode(" Ni"),
      0xf1,
      ...new TextEncoder().encode("o Deck "),
      0x96,
      0x20,
      0xdc,
      ...new TextEncoder().encode("ber,49.99\r\n"),
    ]);
    const decoded = decodeImportFile(bytes);
    assert.ok("text" in decoded);
    assert.match(decoded.text, /Café Niño Deck – Über/);
    assert.equal(decoded.notices.length, 1);
    const { products } = readProductImport(decoded.text, "usd", "en");
    assert.equal(products[0]?.name, "Café Niño Deck – Über");
  });

  test("reads UTF-8 and UTF-16 without a notice", () => {
    const utf8 = decodeImportFile(
      new TextEncoder().encode("\ufeffHandle,Title\nnino,Niño"),
    );
    assert.deepEqual(utf8, {
      text: "Handle,Title\nnino,Niño",
      notices: [],
    });

    const text = "Handle\tTitle\nnino\tNiño";
    const utf16 = new Uint8Array(2 + text.length * 2);
    utf16.set([0xff, 0xfe]);
    for (let index = 0; index < text.length; index += 1) {
      utf16[2 + index * 2] = text.charCodeAt(index);
    }
    assert.deepEqual(decodeImportFile(utf16), { text, notices: [] });
  });

  test("reads text with a stray control character", () => {
    const decoded = decodeImportFile(
      new TextEncoder().encode("Handle,Title,Price\nits,It\u0092s great,9\n"),
    );
    assert.ok("text" in decoded);
    assert.equal(decoded.notices.length, 0);
  });

  test("refuses a file that isn't text", () => {
    const jpeg = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    const decoded = decodeImportFile(jpeg);
    assert.ok("error" in decoded);
    assert.match(decoded.error, /isn't a CSV/);
  });
});

describe("readProductImport delimiters", () => {
  test("reads a semicolon-separated file with decimal commas", () => {
    const { products, errors } = readProductImport(
      "Handle;Title;Price;Stock\nsemi-deck;Semi Deck;49,99;3\n",
      "eur",
      "en",
    );
    assert.deepEqual(errors, []);
    assert.equal(products[0]?.name, "Semi Deck");
    assert.equal(products[0]?.variants[0]?.price, 4999);
    assert.equal(products[0]?.variants[0]?.inventory, 3);
  });
});

describe("readProductImport with Shopify's full export", () => {
  const fullHeader = [
    "Handle",
    "Title",
    "Body (HTML)",
    "Vendor",
    "Product Category",
    "Type",
    "Tags",
    "Published",
    "Option1 Name",
    "Option1 Value",
    "Option1 Linked To",
    "Option2 Name",
    "Option2 Value",
    "Option2 Linked To",
    "Option3 Name",
    "Option3 Value",
    "Option3 Linked To",
    "Variant SKU",
    "Variant Grams",
    "Variant Inventory Tracker",
    "Variant Inventory Qty",
    "Variant Inventory Policy",
    "Variant Fulfillment Service",
    "Variant Price",
    "Variant Compare At Price",
    "Variant Requires Shipping",
    "Variant Taxable",
    "Variant Barcode",
    "Image Src",
    "Image Position",
    "Image Alt Text",
    "Gift Card",
    "SEO Title",
    "SEO Description",
    "Variant Image",
    "Variant Weight Unit",
    "Variant Tax Code",
    "Cost per item",
    "Status",
  ];

  function fullRow(values: Partial<Record<string, string>>) {
    return fullHeader.map((name) => values[name] ?? "");
  }

  function productRows(
    handle: string,
    values: Partial<Record<string, string>>,
    sizes: string[] = [],
  ) {
    const first = {
      Handle: handle,
      Title: handle,
      Vendor: "Kickflip",
      Type: "Deck",
      Tags: "skate, demo",
      Published: "true",
      "Option1 Name": sizes.length > 0 ? "Size" : "Title",
      "Option1 Value": sizes[0] ?? "Default Title",
      "Variant SKU": `${handle}-0`,
      "Variant Grams": "1200",
      "Variant Inventory Qty": "5",
      "Variant Price": "50.00",
      "Variant Compare At Price": "65.00",
      "Gift Card": "false",
      Status: "active",
      ...values,
    };
    return [
      fullRow(first),
      ...sizes.slice(1).map((size, index) =>
        fullRow({
          Handle: handle,
          "Option1 Value": size,
          "Variant SKU": `${handle}-${index + 1}`,
          "Variant Grams": "1200",
          "Variant Inventory Qty": "5",
          "Variant Price": "50.00",
        }),
      ),
    ];
  }

  test("keeps active products that aren't published as drafts", () => {
    const { products } = readProductImport(
      toCsv(fullHeader, [
        ...productRows("live-deck", { Published: "true", Status: "active" }),
        ...productRows("hidden-deck", { Published: "false", Status: "active" }),
        ...productRows("draft-deck", { Published: "true", Status: "draft" }),
        ...productRows("old-deck", { Published: "false", Status: "archived" }),
      ]),
      "usd",
      "en",
    );
    assert.deepEqual(
      products.map((product) => [product.handle, product.status]),
      [
        ["live-deck", "active"],
        ["hidden-deck", "draft"],
        ["draft-deck", "draft"],
        ["old-deck", "archived"],
      ],
    );
    assert.ok(
      getImportNotices(products).includes(
        "1 active product isn't published to the online store, so it's imported as a draft.",
      ),
    );
  });

  test("imports the search title and description", () => {
    const { products } = readProductImport(
      toCsv(fullHeader, [
        ...productRows(
          "street-deck",
          {
            "SEO Title": "Street Deck | Kickflip",
            "SEO Description": "A 7-ply maple deck for parks and streets.",
          },
          ["8.0", "8.25"],
        ),
        ...productRows("plain-deck", {}),
        ...productRows("long-deck", {
          "SEO Title": "x".repeat(121),
          "SEO Description": "y".repeat(321),
        }),
      ]),
      "usd",
      "en",
    );
    const [street, plain, long] = products;
    assert.equal(street?.seoTitle, "Street Deck | Kickflip");
    assert.equal(
      street?.seoDescription,
      "A 7-ply maple deck for parks and streets.",
    );
    assert.equal(plain?.seoTitle, null);
    assert.equal(plain?.seoDescription, null);
    assert.deepEqual(long?.errors, [
      { row: 5, message: "Keep the search title to 120 characters." },
      { row: 5, message: "Keep the search description to 320 characters." },
    ]);

    const [plan] = planProductImport(
      products,
      { bySlug: new Map(), bySku: new Map() },
      new Map(),
      "en",
    );
    assert.equal(plan?.input.seoTitle, "Street Deck | Kickflip");
    assert.equal(
      plan?.input.seoDescription,
      "A 7-ply maple deck for parks and streets.",
    );
  });

  test("keeps the search fields of a file without those columns", () => {
    const [product] = readProductImport(
      "Handle,Title,Price\ndeck,Deck,50\n",
      "usd",
      "en",
    ).products;
    assert.equal(product?.seoTitle, undefined);
    assert.equal(product?.seoDescription, undefined);
  });

  test("lists every column it ignores with the rows that had data in it", () => {
    const { ignoredColumns } = readProductImport(
      toCsv(fullHeader, [
        ...productRows("street-deck", {}, ["8.0", "8.25", "8.5"]),
        ...productRows("grip-tape", { "Variant Compare At Price": "" }),
      ]),
      "usd",
      "en",
    );
    assert.equal(ignoredColumns[0]?.position, 4);
    assert.deepEqual(
      ignoredColumns.map(({ name, rows }) => ({ name, rows })),
      [
        { name: "Vendor", rows: 2 },
        { name: "Product Category", rows: 0 },
        { name: "Type", rows: 2 },
        { name: "Tags", rows: 2 },
        { name: "Option1 Linked To", rows: 0 },
        { name: "Option2 Linked To", rows: 0 },
        { name: "Option3 Linked To", rows: 0 },
        { name: "Variant Grams", rows: 4 },
        { name: "Variant Inventory Tracker", rows: 0 },
        { name: "Variant Inventory Policy", rows: 0 },
        { name: "Variant Fulfillment Service", rows: 0 },
        { name: "Variant Compare At Price", rows: 1 },
        { name: "Variant Requires Shipping", rows: 0 },
        { name: "Variant Taxable", rows: 0 },
        { name: "Variant Barcode", rows: 0 },
        { name: "Image Position", rows: 0 },
        { name: "Image Alt Text", rows: 0 },
        { name: "Gift Card", rows: 2 },
        { name: "Variant Weight Unit", rows: 0 },
        { name: "Variant Tax Code", rows: 0 },
        { name: "Cost per item", rows: 0 },
      ],
    );
  });

  test("says which descriptions lose their formatting", () => {
    const { products } = readProductImport(
      toCsv(fullHeader, [
        ...productRows("street-deck", {
          "Body (HTML)": "<p>Built for <strong>parks</strong>.</p>",
        }),
        ...productRows("grip-tape", { "Body (HTML)": "Grippy &amp; sharp" }),
      ]),
      "usd",
      "en",
    );
    assert.equal(products[0]?.description, "Built for parks.");
    assert.equal(products[1]?.description, "Grippy & sharp");
    assert.deepEqual(getImportNotices(products), [
      "1 description has formatting such as bold or lists. It's imported as plain text.",
    ]);
  });

  test("keeps paragraphs and line breaks without calling them lost formatting", () => {
    const { products } = readProductImport(
      toCsv(fullHeader, [
        ...productRows("street-deck", {
          "Body (HTML)":
            '<meta charset="utf-8"><p><span data-mce-fragment="1">Built for parks.</span></p><p>Ships in 2 days.</p>',
        }),
        ...productRows("grip-tape", {
          "Body (HTML)": textToHtml("Line one\nLine two"),
        }),
      ]),
      "usd",
      "en",
    );
    assert.equal(products[1]?.description, "Line one\nLine two");
    assert.deepEqual(getImportNotices(products), []);
  });

  test("reads Shopify's newer Published on online store column", () => {
    const [product] = readProductImport(
      "Title,URL handle,Description,Published on online store,Status,Price\nDeck,deck,hi,FALSE,Active,10\n",
      "usd",
      "en",
    ).products;
    assert.equal(product?.status, "draft");
    assert.deepEqual(getImportNotices(product ? [product] : []), [
      "1 active product isn't published to the online store, so it's imported as a draft.",
    ]);
  });

  test("imports the first 1,000 products of a bigger file and lists the rest", () => {
    const rows = Array.from({ length: 1003 }, (_, index) =>
      productRows(`deck-${index + 1}`, {}),
    ).flat();
    const { products, errors, skippedProducts } = readProductImport(
      toCsv(fullHeader, rows),
      "usd",
      "en",
    );
    assert.deepEqual(errors, []);
    assert.equal(products.length, 1000);
    assert.equal(products.at(-1)?.handle, "deck-1000");
    assert.deepEqual(skippedProducts, [
      { handle: "deck-1001", name: "deck-1001", row: 1002 },
      { handle: "deck-1002", name: "deck-1002", row: 1003 },
      { handle: "deck-1003", name: "deck-1003", row: 1004 },
    ]);
  });
});
