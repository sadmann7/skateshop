import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  decodeImportFile,
  type ExistingProduct,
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
    const { products, errors } = readProductImport(shopifyCsv, "usd");
    assert.deepEqual(errors, []);
    assert.equal(products.length, 2);

    const [wheels, grip] = products;
    assert.deepEqual(wheels, {
      handle: "street-wheels",
      name: "Street Wheels",
      description: "Fast & smooth.\nSet of 4",
      status: "active",
      options: [
        { name: "Size", values: ["52mm", "54mm"] },
        { name: "Hardness", values: ["99A"] },
      ],
      variants: [
        {
          row: 2,
          sku: "WHL-52-99",
          price: 3400,
          inventory: 12,
          values: ["52mm", "99A"],
        },
        {
          row: 3,
          sku: "WHL-54-99",
          price: 3600,
          inventory: 0,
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

  test("reads a simple file without handles or options", () => {
    const { products, errors } = readProductImport(
      "Name,Price,SKU\nClassic Deck,49.99,DECK-1\n",
      "eur",
    );
    assert.deepEqual(errors, []);
    assert.equal(products[0]?.handle, "classic-deck");
    assert.equal(products[0]?.status, null);
    assert.equal(products[0]?.description, undefined);
    assert.deepEqual(products[0]?.variants[0], {
      row: 2,
      sku: "DECK-1",
      price: 4999,
      inventory: null,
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
    );
    assert.deepEqual(
      products.map((product) => product.errors),
      [
        [
          {
            row: 2,
            message: "Use lowercase letters, numbers and single hyphens.",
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
    ).products;
    assert.deepEqual(product?.errors, []);
    assert.equal(product?.variants[0]?.inventory, 0);
    assert.deepEqual(product?.warnings, ["Negative stock is imported as 0."]);
  });

  test("reads option values from their own column when an option is skipped", () => {
    const [product] = readProductImport(
      "Handle,Title,Option1 Name,Option1 Value,Option2 Name,Option2 Value,Option3 Name,Option3 Value,Variant Price\ntee,Tee,Size,M,,,Color,Red,20\ntee,,,L,,,,Blue,20\n",
      "usd",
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
    ).products;
    assert.equal(product?.hasOptionColumns, true);
    assert.deepEqual(product?.errors, []);
    assert.deepEqual(product?.options, [{ name: "Size", values: ["M", "L"] }]);
  });

  test("rejects two options with the same name", () => {
    const [product] = readProductImport(
      "Handle,Title,Option1 Name,Option1 Value,Option2 Name,Option2 Value,Variant Price\ntee,Tee,Size,M,size,L,20\n",
      "usd",
    ).products;
    assert.deepEqual(product?.errors, [
      { row: 2, message: "Give each option a different name." },
    ]);
  });

  test("asks for the columns it can't do without", () => {
    assert.deepEqual(readProductImport("SKU,Stock\nA,1\n", "usd").errors, [
      { row: 1, message: "Add a Handle or Title column." },
      { row: 1, message: "Add a Variant Price or Price column." },
    ]);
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
    images: [{}],
  };

  test("updates the product a handle matches, keeping its IDs, URL and loaded stock", () => {
    const { products } = readProductImport(shopifyCsv, "usd");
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
    const { products } = readProductImport(decoded.text, "usd");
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
    );
    assert.deepEqual(errors, []);
    assert.equal(products[0]?.name, "Semi Deck");
    assert.equal(products[0]?.variants[0]?.price, 4999);
    assert.equal(products[0]?.variants[0]?.inventory, 3);
  });
});
