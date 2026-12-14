import type {
  ProductInput,
  ProductOptionInput,
  ProductVariantInput,
} from "@skateshop/db/catalog";

import { z } from "zod";

import { maxInventory, maxSkuLength } from "./catalog-limits.ts";
import { detectDelimiter, parseCsv } from "./csv-parse.ts";
import {
  getProductSlugError,
  maxOptions,
  maxOptionTextLength,
  maxVariants,
  parsePrice,
  searchDescriptionLength,
  searchTitleLength,
} from "./product-form.ts";
import { normalizeHandle, toHandle } from "./slug.ts";

export const maxImportBytes = 4 * 1024 * 1024;
export const maxImportProducts = 1000;
export const maxImportImages = 10;

type ProductStatus = ProductInput["status"];

export interface ImportIssue {
  row: number;
  message: string;
}

export interface ImportVariant {
  row: number;
  sku: string | null;
  /** The file's name for a variant of a product without options, used to match it when it has no SKU. */
  name: string | null;
  price: number;
  /** Null when the file leaves stock out, so an update keeps the current stock. */
  inventory: number | null;
  /** The stock when the file was exported, so an update saves the change since then instead of putting back stock sold after the export. */
  exportedInventory: number | null;
  values: string[];
}

export interface ImportProduct {
  handle: string;
  name: string;
  /** Undefined when the file has no description column, so an update keeps the current one. */
  description: string | null | undefined;
  /** Undefined when the file has no search title column, so an update keeps the current one. */
  seoTitle: string | null | undefined;
  /** Undefined when the file has no search description column, so an update keeps the current one. */
  seoDescription: string | null | undefined;
  /** Null when the file has no status, so an update keeps the current one and a new product starts as a draft. */
  status: ProductStatus | null;
  /** Whether the file marks the product active but not published to the online store, so it comes in as a draft. */
  isUnpublished: boolean;
  /** Whether the description has formatting, such as bold or lists, that plain text drops. */
  hasLostFormatting: boolean;
  options: { name: string; values: string[] }[];
  variants: ImportVariant[];
  images: string[];
  /** Whether the product's rows name an option, since an update without them keeps the product's options and variants. */
  hasOptionColumns: boolean;
  /** Whether the file has a SKU column, since an update without one keeps the current SKUs. */
  hasSkuColumn: boolean;
  rows: number[];
  errors: ImportIssue[];
  warnings: string[];
}

const columnNames = {
  handle: ["handle", "slug", "url handle"],
  name: ["title", "name", "product name"],
  description: ["body (html)", "body html", "description"],
  seoTitle: ["seo title", "search title"],
  seoDescription: ["seo description", "search description"],
  status: ["status"],
  published: ["published", "published on online store"],
  sku: ["variant sku", "sku"],
  variantName: ["variant name"],
  price: ["variant price", "price"],
  inventory: ["variant inventory qty", "inventory", "stock", "quantity"],
  exportedInventory: ["exported inventory qty"],
  image: ["image src", "image url", "image"],
  variantImage: ["variant image"],
  option1Name: ["option1 name"],
  option1Value: ["option1 value"],
  option2Name: ["option2 name"],
  option2Value: ["option2 value"],
  option3Name: ["option3 name"],
  option3Value: ["option3 value"],
} as const;

type Column = keyof typeof columnNames;
type ImportRow = Record<Column, string>;

const optionColumns = [
  ["option1Name", "option1Value"],
  ["option2Name", "option2Value"],
  ["option3Name", "option3Value"],
] as const;

const imageUrl = z.url({
  protocol: /^https$/,
  error: "Use an image link that starts with https://.",
});

const rowSchema = z.object({
  name: z.string().max(120, "Keep the name to 120 characters."),
  seoTitle: z
    .string()
    .max(
      searchTitleLength.max,
      `Keep the search title to ${searchTitleLength.max} characters.`,
    ),
  seoDescription: z
    .string()
    .max(
      searchDescriptionLength.max,
      `Keep the search description to ${searchDescriptionLength.max} characters.`,
    ),
  sku: z
    .string()
    .max(maxSkuLength, `Keep the SKU to ${maxSkuLength} characters.`),
  variantName: z.string().max(80, "Keep the variant name to 80 characters."),
  inventory: z
    .string()
    .regex(/^-?\d*$/, "Enter stock as a whole number.")
    .refine(
      (value) => !/^\d+$/.test(value) || Number(value) <= maxInventory,
      `Keep stock to ${maxInventory.toLocaleString("en-US")}.`,
    ),
  status: z
    .string()
    .toLowerCase()
    .pipe(
      z.enum(["", "active", "draft", "archived"], {
        error: "Use active, draft or archived for the status.",
      }),
    ),
  published: z
    .string()
    .toLowerCase()
    .pipe(
      z.enum(["", "true", "false"], {
        error: "Use TRUE or FALSE for published.",
      }),
    ),
  image: z.union([z.literal(""), imageUrl]),
  variantImage: z.union([z.literal(""), imageUrl]),
  option1Name: z.string().max(maxOptionTextLength, optionTooLong()),
  option1Value: z.string().max(maxOptionTextLength, optionTooLong()),
  option2Name: z.string().max(maxOptionTextLength, optionTooLong()),
  option2Value: z.string().max(maxOptionTextLength, optionTooLong()),
  option3Name: z.string().max(maxOptionTextLength, optionTooLong()),
  option3Value: z.string().max(maxOptionTextLength, optionTooLong()),
});

function optionTooLong() {
  return `Keep option names and values to ${maxOptionTextLength} characters.`;
}

const entities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** Turns a product description written in HTML, as Shopify exports it, into plain text with line breaks. */
export function htmlToText(html: string) {
  return html
    .replaceAll(/<br\s*\/?>/gi, "\n")
    .replaceAll(/<\/(p|div|li|h[1-6])>/gi, "\n")
    .replaceAll(/<[^>]*>/g, "")
    .replaceAll(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
      if (entity.startsWith("#")) {
        const codePoint = /^#x/i.test(entity)
          ? Number.parseInt(entity.slice(2), 16)
          : Number(entity.slice(1));
        return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
      }
      return entities[entity.toLowerCase()] ?? match;
    })
    .replaceAll(/[ \t]+\n/g, "\n")
    .replaceAll(/\n{3,}/g, "\n\n")
    .trim();
}

function getColumnIndexes(header: string[]) {
  const indexes: Partial<Record<Column, number>> = {};
  for (const [index, cell] of header.entries()) {
    const name = cell.trim().toLowerCase();
    for (const [column, names] of Object.entries(columnNames)) {
      const key = column as Column;
      if (
        indexes[key] === undefined &&
        (names as readonly string[]).includes(name)
      ) {
        indexes[key] = index;
      }
    }
  }
  return indexes;
}

/** Drops the quote that skateshop's and other exports put before text starting like a formula, so it reads back as written. */
function readCell(cell: string) {
  const text = cell.trim();
  return /^'+[=+\-@\t\r]/.test(text) ? text.slice(1) : text;
}

const notCsvError =
  "This file isn't a CSV. Save or download the spreadsheet as CSV and choose that file.";

/** Turns an uploaded file into text, reading UTF-8 and UTF-16, and Windows-1252 as Excel on Windows saves CSVs, and refusing binary files, which have null bytes that text doesn't. */
export function decodeImportFile(
  bytes: Uint8Array,
): { text: string; notices: string[] } | { error: string } {
  const notices: string[] = [];
  let text: string;
  if (
    (bytes[0] === 0xff && bytes[1] === 0xfe) ||
    (bytes[0] === 0xfe && bytes[1] === 0xff)
  ) {
    text = new TextDecoder(bytes[0] === 0xff ? "utf-16le" : "utf-16be").decode(
      bytes,
    );
  } else if (bytes.includes(0)) {
    return { error: notCsvError };
  } else {
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder("windows-1252").decode(bytes);
      notices.push(
        "This file was read as a CSV saved by Excel on Windows. Check that accented letters look right.",
      );
    }
  }

  return { text, notices };
}

export interface IgnoredColumn {
  name: string;
  /** The column's place in the header, counted from 1. */
  position: number;
  /** How many rows have something in this column. */
  rows: number;
}

export interface SkippedProduct {
  handle: string;
  name: string;
  row: number;
}

export interface ProductImportFile {
  products: ImportProduct[];
  errors: ImportIssue[];
  ignoredColumns: IgnoredColumn[];
  /** Products past the first `maxImportProducts`, left for another file. */
  skippedProducts: SkippedProduct[];
}

/** Whether the HTML has tags beyond paragraphs, line breaks and the bare wrappers Shopify's editor adds, which plain text keeps. */
function hasFormatting(html: string) {
  return /<\/?(?!(?:p|br|div|span|meta)\b)[a-z][^>]*>/i.test(html);
}

/** Reads products from a CSV in skateshop's or Shopify's product export format, grouping rows by handle and checking each one. */
export function readProductImport(
  text: string,
  currency: string,
  locale: string,
): ProductImportFile {
  const { delimiter, body } = detectDelimiter(text);
  const [header, ...records] = parseCsv(body, delimiter);
  const empty = { ignoredColumns: [], skippedProducts: [] };
  if (!header) {
    return {
      products: [],
      errors: [{ row: 1, message: "This file is empty." }],
      ...empty,
    };
  }

  const indexes = getColumnIndexes(header.cells);
  const errors: ImportIssue[] = [];
  if (indexes.handle === undefined && indexes.name === undefined) {
    errors.push({ row: 1, message: "Add a Handle or Title column." });
  }
  if (indexes.price === undefined) {
    errors.push({ row: 1, message: "Add a Variant Price or Price column." });
  }
  if (errors.length > 0) return { products: [], errors, ...empty };

  const readIndexes = new Set<number>(Object.values(indexes));
  const ignoredColumns = header.cells.flatMap((cell, index) => {
    if (readIndexes.has(index)) return [];
    const rows = records.filter(({ cells }) =>
      readCell(cells[index] ?? ""),
    ).length;
    const name = cell.trim();
    if (!name && rows === 0) return [];
    return [{ name: name || `Column ${index + 1}`, position: index + 1, rows }];
  });

  const groups = new Map<string, { row: number; values: ImportRow }[]>();
  for (const { row, cells } of records) {
    const values = Object.fromEntries(
      Object.keys(columnNames).map((column) => {
        const index = indexes[column as Column];
        return [
          column,
          index === undefined ? "" : readCell(cells[index] ?? ""),
        ];
      }),
    ) as ImportRow;
    const handle = normalizeHandle(
      values.handle || toHandle(values.name, locale),
      locale,
    );
    if (!handle) {
      errors.push({ row, message: "Give the row a handle or a title." });
      continue;
    }
    groups.set(handle, [...(groups.get(handle) ?? []), { row, values }]);
  }

  const groupList = [...groups];
  const skippedProducts = groupList
    .slice(maxImportProducts)
    .map(([handle, rows]) => ({
      handle,
      name: rows.find(({ values }) => values.name)?.values.name ?? "",
      row: rows[0]?.row ?? 1,
    }));

  const seenSkus = new Set<string>();
  const products = groupList.slice(0, maxImportProducts).map(([handle, rows]) =>
    readProduct(handle, rows, {
      currency,
      hasDescription: indexes.description !== undefined,
      hasSeoTitle: indexes.seoTitle !== undefined,
      hasSeoDescription: indexes.seoDescription !== undefined,
      hasInventory: indexes.inventory !== undefined,
      hasOptionColumns: optionColumns.some(
        ([nameColumn]) => indexes[nameColumn] !== undefined,
      ),
      hasSkuColumn: indexes.sku !== undefined,
      seenSkus,
    }),
  );

  return {
    products,
    errors,
    ignoredColumns,
    skippedProducts,
  };
}

function readProduct(
  handle: string,
  rows: { row: number; values: ImportRow }[],
  context: {
    currency: string;
    hasDescription: boolean;
    hasSeoTitle: boolean;
    hasSeoDescription: boolean;
    hasInventory: boolean;
    hasOptionColumns: boolean;
    hasSkuColumn: boolean;
    seenSkus: Set<string>;
  },
): ImportProduct {
  const errors: ImportIssue[] = [];
  const warnings: string[] = [];
  const [first] = rows;
  const firstRow = first?.row ?? 1;

  for (const { row, values } of rows) {
    const result = rowSchema.safeParse(values);
    if (!result.success) {
      for (const issue of result.error.issues) {
        errors.push({ row, message: issue.message });
      }
    }
  }

  const slugError = getProductSlugError(handle);
  if (slugError) errors.push({ row: firstRow, message: slugError });

  const name = rows.find(({ values }) => values.name)?.values.name ?? "";
  if (!name)
    errors.push({ row: firstRow, message: "Add the product's title." });

  const descriptionHtml =
    rows.find(({ values }) => values.description)?.values.description ?? "";
  const description = context.hasDescription
    ? htmlToText(descriptionHtml) || null
    : undefined;
  const seoTitle = context.hasSeoTitle
    ? rows.find(({ values }) => values.seoTitle)?.values.seoTitle || null
    : undefined;
  const seoDescription = context.hasSeoDescription
    ? rows.find(({ values }) => values.seoDescription)?.values.seoDescription ||
      null
    : undefined;
  if (description && description.length > 5000) {
    errors.push({
      row: firstRow,
      message: "Keep the description to 5,000 characters.",
    });
  }

  const statusText = rows
    .find(({ values }) => values.status)
    ?.values.status.toLowerCase();
  const publishedText = rows
    .find(({ values }) => values.published)
    ?.values.published.toLowerCase();
  const isUnpublished = statusText === "active" && publishedText === "false";
  const status: ProductStatus | null = isUnpublished
    ? "draft"
    : statusText === "active" ||
        statusText === "draft" ||
        statusText === "archived"
      ? statusText
      : publishedText === "true"
        ? "active"
        : publishedText === "false"
          ? "draft"
          : null;

  const optionRow = rows.find(({ values }) =>
    optionColumns.some(([nameColumn]) => values[nameColumn]),
  )?.values;
  const hasOptionColumns = context.hasOptionColumns && optionRow !== undefined;
  let optionFields = optionColumns.flatMap(([nameColumn, valueColumn]) => {
    const optionName = optionRow?.[nameColumn] ?? "";
    return optionName ? [{ name: optionName, valueColumn }] : [];
  });

  const variantRows = rows.filter(
    ({ values }) =>
      values.price ||
      values.sku ||
      optionColumns.some(([, valueColumn]) => values[valueColumn]),
  );
  const isDefaultOnly =
    optionFields.length === 1 &&
    optionFields[0]?.name.toLowerCase() === "title" &&
    variantRows.every(
      ({ values }) => values.option1Value.toLowerCase() === "default title",
    );
  if (isDefaultOnly) optionFields = [];
  const optionNames = optionFields.map((field) => field.name);
  if (optionNames.length > maxOptions) {
    errors.push({
      row: firstRow,
      message: `Keep it to ${maxOptions} options.`,
    });
  }
  if (
    new Set(optionNames.map((optionName) => optionName.toLowerCase())).size <
    optionNames.length
  ) {
    errors.push({
      row: firstRow,
      message: "Give each option a different name.",
    });
  }

  const variants: ImportVariant[] = [];
  const seenCombinations = new Set<string>();
  const seenNames = new Set<string>();
  let hasNegativeStock = false;
  for (const { row, values } of variantRows) {
    const optionValues = optionFields.map((field) => values[field.valueColumn]);
    for (const [index, value] of optionValues.entries()) {
      if (!value) {
        errors.push({ row, message: `Fill in ${optionNames[index]}.` });
      }
    }
    const combination = optionValues.join("\u0000").toLowerCase();
    if (
      seenCombinations.has(combination) &&
      (optionNames.length > 0 || hasOptionColumns)
    ) {
      errors.push({
        row,
        message:
          optionNames.length > 0
            ? "Another row of this product has the same options."
            : "Give each variant of this product option values.",
      });
    }
    seenCombinations.add(combination);

    const price = parsePrice(values.price, context.currency);
    if (price === null) {
      errors.push({ row, message: "Enter a price, such as 24.99." });
    }

    const variantName =
      optionNames.length === 0 ? values.variantName || null : null;
    if (variantName && seenNames.has(variantName.toLowerCase())) {
      errors.push({
        row,
        message: "Another row of this product has the same variant name.",
      });
    }
    if (variantName) seenNames.add(variantName.toLowerCase());

    const sku = values.sku || null;
    if (sku && context.seenSkus.has(sku)) {
      errors.push({ row, message: `Another row already uses SKU ${sku}.` });
    }
    if (sku) context.seenSkus.add(sku);

    const stock =
      context.hasInventory && /^-?\d+$/.test(values.inventory)
        ? Number(values.inventory)
        : null;
    if (stock !== null && stock < 0 && !hasNegativeStock) {
      hasNegativeStock = true;
      warnings.push("Negative stock is imported as 0.");
    }
    const exportedStock =
      stock !== null && /^\d+$/.test(values.exportedInventory)
        ? Number(values.exportedInventory)
        : null;
    variants.push({
      row,
      sku,
      name: variantName,
      price: price ?? 0,
      inventory: stock === null ? null : Math.max(stock, 0),
      exportedInventory:
        exportedStock !== null && exportedStock <= maxInventory
          ? exportedStock
          : null,
      values: optionValues,
    });
  }

  if (variants.length === 0) {
    errors.push({
      row: firstRow,
      message: "Add a price for at least one variant.",
    });
  } else if (variants.length > maxVariants) {
    errors.push({
      row: firstRow,
      message: `Keep it to ${maxVariants} variants.`,
    });
  }

  const options = optionNames.map((optionName, index) => ({
    name: optionName,
    values: [
      ...new Map(
        variants.map((variant) => {
          const value = variant.values[index] ?? "";
          return [value.toLowerCase(), value];
        }),
      ).values(),
    ].filter(Boolean),
  }));

  const imageUrls = [
    ...new Set(
      rows.flatMap(({ values }) =>
        [values.image, values.variantImage].filter(
          (url) => imageUrl.safeParse(url).success,
        ),
      ),
    ),
  ];
  if (imageUrls.length > maxImportImages) {
    warnings.push(`Only the first ${maxImportImages} images are copied.`);
  }

  return {
    handle,
    name,
    description,
    seoTitle,
    seoDescription,
    status,
    isUnpublished,
    hasLostFormatting:
      description !== undefined && hasFormatting(descriptionHtml),
    options,
    variants,
    images: imageUrls.slice(0, maxImportImages),
    hasOptionColumns,
    hasSkuColumn: context.hasSkuColumn,
    rows: rows.map(({ row }) => row),
    errors,
    warnings,
  };
}

export type ImportPreview =
  | { error: string; fileErrors?: undefined; plans?: undefined }
  | {
      error?: undefined;
      fileErrors: ImportIssue[];
      notices: string[];
      ignoredColumns: IgnoredColumn[];
      skippedProducts: SkippedProduct[];
      /** The SHA-256 of the file's text, which records the products each import saves. */
      fileHash: string;
      plans: ImportPlan[];
    };

export interface ImportMatches {
  /** Product IDs by any of their slugs. */
  bySlug: Map<string, string>;
  /** Product IDs by the SKU of one of their variants. */
  bySku: Map<string, string>;
}

export interface ExistingProduct {
  id: string;
  status: ProductStatus;
  name: string;
  description: string | null;
  slug: string;
  variants: {
    id: string;
    name: string;
    sku: string | null;
    price: number;
    inventory: number;
    optionValueIds: string[];
    isOrdered: boolean;
  }[];
  options: {
    id: string;
    name: string;
    values: { id: string; value: string }[];
  }[];
  images: { url: string }[];
}

export interface ImportPlan {
  handle: string;
  name: string;
  isUnpublished: boolean;
  hasLostFormatting: boolean;
  rows: number[];
  action: "create" | "update";
  productId: string | null;
  input: ProductInput;
  /** Image links to copy, left empty for a product that already has images. */
  images: string[];
  removedVariants: string[];
  errors: ImportIssue[];
  warnings: string[];
  /** When an import of the same file already saved this product, so importing the file again skips it. */
  importedAt: string | null;
}

const defaultVariantName = "Default";

function getOptionValueIndexes(
  options: { values: string[] }[],
  values: string[],
) {
  return options.map((option, index) => {
    const value = values[index]?.toLowerCase();
    return option.values.findIndex((item) => item.toLowerCase() === value);
  });
}

function getVariantName(
  options: { name: string }[],
  variant: { name: string | null; values: string[] },
) {
  return options.length > 0
    ? variant.values.join(" / ")
    : (variant.name ?? defaultVariantName);
}

function findProductId(product: ImportProduct, matches: ImportMatches) {
  const errors: ImportIssue[] = [];
  const bySlug = matches.bySlug.get(product.handle) ?? null;
  const skuOwners = new Map<string, number>();
  for (const variant of product.variants) {
    const owner = variant.sku ? matches.bySku.get(variant.sku) : undefined;
    if (owner && !skuOwners.has(owner)) skuOwners.set(owner, variant.row);
  }

  if (bySlug) {
    for (const variant of product.variants) {
      const owner = variant.sku ? matches.bySku.get(variant.sku) : undefined;
      if (owner && owner !== bySlug) {
        errors.push({
          row: variant.row,
          message: `SKU ${variant.sku} belongs to another product.`,
        });
      }
    }
    return { productId: bySlug, errors };
  }
  if (skuOwners.size > 1) {
    errors.push({
      row: product.rows[0] ?? 1,
      message: "These SKUs belong to different products.",
    });
  }
  const [productId = null] = skuOwners.keys();
  return { productId, errors };
}

function getSearchFields(product: ImportProduct) {
  return {
    ...(product.seoTitle === undefined ? {} : { seoTitle: product.seoTitle }),
    ...(product.seoDescription === undefined
      ? {}
      : { seoDescription: product.seoDescription }),
  };
}

function planCreate(product: ImportProduct, locale: string): ProductInput {
  return {
    status: product.status ?? "draft",
    locale,
    name: product.name,
    description: product.description ?? null,
    ...getSearchFields(product),
    slug: product.handle,
    options: product.options.map((option) => ({
      name: option.name,
      values: option.values.map((value) => ({ value })),
    })),
    variants: product.variants.map((variant) => ({
      name: getVariantName(product.options, variant),
      sku: variant.sku,
      price: variant.price,
      inventory: variant.inventory ?? 0,
      ...(product.options.length > 0
        ? {
            optionValues: getOptionValueIndexes(
              product.options,
              variant.values,
            ),
          }
        : {}),
    })),
  };
}

function planUpdate(
  product: ImportProduct,
  existing: ExistingProduct,
  locale: string,
) {
  const errors: ImportIssue[] = [];
  const options: ProductOptionInput[] = product.options.map((option) => {
    const match = existing.options.find(
      (item) => item.name.toLowerCase() === option.name.toLowerCase(),
    );
    return {
      id: match?.id,
      name: option.name,
      values: option.values.map((value) => ({
        id: match?.values.find(
          (item) => item.value.toLowerCase() === value.toLowerCase(),
        )?.id,
        value,
      })),
    };
  });

  const matched = new Set<string>();
  const variants: ProductVariantInput[] = product.variants.map((variant) => {
    const name = getVariantName(product.options, variant);
    const match =
      existing.variants.find(
        (item) =>
          !matched.has(item.id) &&
          variant.sku !== null &&
          item.sku === variant.sku,
      ) ??
      existing.variants.find(
        (item) =>
          !matched.has(item.id) &&
          (product.options.length > 0 || variant.name !== null
            ? item.name.toLowerCase() === name.toLowerCase()
            : existing.variants.length === 1 && product.variants.length === 1),
      );
    if (match) matched.add(match.id);
    return {
      id: match?.id,
      name:
        product.options.length > 0 || variant.name !== null
          ? name
          : (match?.name ?? name),
      sku: product.hasSkuColumn ? variant.sku : (match?.sku ?? null),
      price: variant.price,
      inventory: variant.inventory ?? match?.inventory ?? 0,
      loadedInventory: match
        ? getLoadedInventory(variant, match.inventory)
        : undefined,
      ...(product.options.length > 0
        ? {
            optionValues: getOptionValueIndexes(
              product.options,
              variant.values,
            ),
          }
        : {}),
    };
  });

  const removed = existing.variants.filter((item) => !matched.has(item.id));
  for (const variant of removed.filter((item) => item.isOrdered)) {
    errors.push({
      row: product.rows[0] ?? 1,
      message: `${variant.name} has orders, so keep it in the file or archive the product instead.`,
    });
  }

  const input: ProductInput = {
    status: product.status ?? existing.status,
    locale,
    name: product.name,
    description:
      product.description === undefined
        ? existing.description
        : product.description,
    ...getSearchFields(product),
    slug: existing.slug,
    options,
    variants,
  };
  return { input, errors, removed: removed.map((item) => item.name) };
}

/** Updates only the variants a file without option columns matches by SKU, by name for a product without options, or the only variant, keeping the product's options and other variants. A named row that matches none adds a variant to a product without options. */
function planKeptOptionsUpdate(
  product: ImportProduct,
  existing: ExistingProduct,
  locale: string,
) {
  const errors: ImportIssue[] = [];
  const updates = new Map<string, ImportVariant>();
  const added: ImportVariant[] = [];
  const hasNames = existing.options.length === 0;
  for (const variant of product.variants) {
    const name = hasNames ? variant.name?.toLowerCase() : undefined;
    const match =
      existing.variants.find(
        (item) =>
          variant.sku !== null &&
          item.sku === variant.sku &&
          !updates.has(item.id),
      ) ??
      existing.variants.find(
        (item) =>
          name !== undefined &&
          item.name.toLowerCase() === name &&
          !updates.has(item.id),
      ) ??
      (name === undefined &&
      existing.variants.length === 1 &&
      product.variants.length === 1
        ? existing.variants[0]
        : undefined);
    if (match) {
      updates.set(match.id, variant);
    } else if (name !== undefined) {
      added.push(variant);
    } else {
      errors.push({
        row: variant.row,
        message: variant.sku
          ? `No variant of this product has SKU ${variant.sku}. Add option columns to add variants.`
          : hasNames
            ? "Add a SKU or a variant name to match this row to a variant."
            : "Add a SKU to match this row to a variant.",
      });
    }
  }
  if (existing.variants.length + added.length > maxVariants) {
    errors.push({
      row: added[0]?.row ?? product.rows[0] ?? 1,
      message: `Keep it to ${maxVariants} variants.`,
    });
  }

  const options: ProductOptionInput[] = existing.options.map((option) => ({
    id: option.id,
    name: option.name,
    values: option.values.map(({ id, value }) => ({ id, value })),
  }));
  const kept: ProductVariantInput[] = existing.variants.map((item) => {
    const update = updates.get(item.id);
    return {
      id: item.id,
      name: (hasNames ? update?.name : null) ?? item.name,
      sku: update && product.hasSkuColumn ? update.sku : item.sku,
      price: update?.price ?? item.price,
      inventory: update?.inventory ?? item.inventory,
      loadedInventory: getLoadedInventory(update, item.inventory),
      ...(options.length > 0
        ? {
            optionValues: existing.options.map((option) =>
              option.values.findIndex((value) =>
                item.optionValueIds.includes(value.id),
              ),
            ),
          }
        : {}),
    };
  });
  const variants: ProductVariantInput[] = [
    ...kept,
    ...added.map((variant) => ({
      name: getVariantName([], variant),
      sku: variant.sku,
      price: variant.price,
      inventory: variant.inventory ?? 0,
    })),
  ];

  const input: ProductInput = {
    status: product.status ?? existing.status,
    locale,
    name: product.name,
    description:
      product.description === undefined
        ? existing.description
        : product.description,
    ...getSearchFields(product),
    slug: existing.slug,
    options,
    variants,
  };
  return { input, errors, removed: [] };
}

/** Takes the file's exported stock as loaded when stock moved since the export, so a save keeps the sales made after it, and today's stock when the file already matches it, so running a file again changes nothing. Never lets the change take stock below zero. */
function getLoadedInventory(
  variant: ImportVariant | undefined,
  current: number,
) {
  if (
    variant?.exportedInventory === null ||
    variant?.exportedInventory === undefined ||
    variant.inventory === null ||
    variant.inventory === current
  ) {
    return current;
  }
  return Math.min(variant.exportedInventory, variant.inventory + current);
}

function isOwnImage(url: string, existing: ExistingProduct) {
  const link = URL.parse(url);
  return existing.images.some(
    (image) =>
      image.url === url ||
      (image.url.startsWith("/") &&
        link?.pathname + (link?.search ?? "") === image.url),
  );
}

/** Decides for each read product whether to create it or update the product its handle or SKUs match, keeping existing variant and option IDs. */
export function planProductImport(
  products: ImportProduct[],
  matches: ImportMatches,
  existingById: Map<string, ExistingProduct>,
  locale: string,
): ImportPlan[] {
  return products.map((product) => {
    const found = findProductId(product, matches);
    const existing = found.productId
      ? existingById.get(found.productId)
      : undefined;
    const warnings = [...product.warnings];

    if (!existing) {
      if (
        product.options.length === 0 &&
        product.variants.length > 1 &&
        product.variants.some((variant) => variant.name === null)
      ) {
        found.errors.push({
          row: product.variants[1]?.row ?? product.rows[0] ?? 1,
          message:
            "Give each variant of this product a variant name or option values.",
        });
      }
      return {
        handle: product.handle,
        name: product.name,
        isUnpublished: product.isUnpublished,
        hasLostFormatting: product.hasLostFormatting,
        rows: product.rows,
        action: "create",
        productId: null,
        input: planCreate(product, locale),
        images: product.images,
        removedVariants: [],
        errors: [...product.errors, ...found.errors],
        warnings,
        importedAt: null,
      };
    }

    const update = product.hasOptionColumns
      ? planUpdate(product, existing, locale)
      : planKeptOptionsUpdate(product, existing, locale);
    const hasImages = existing.images.length > 0;
    if (hasImages && product.images.some((url) => !isOwnImage(url, existing))) {
      warnings.push("Images aren't copied since the product already has some.");
    }
    const addsStockChange = update.input.variants.some(
      (variant) =>
        variant.loadedInventory !== undefined &&
        variant.loadedInventory !== variant.inventory &&
        variant.loadedInventory !==
          existing.variants.find((item) => item.id === variant.id)?.inventory,
    );
    if (addsStockChange) {
      warnings.push(
        "Stock changed since this file was exported, so the file's stock changes are added to today's stock. An edited copy of a file you already imported adds them again.",
      );
    }
    return {
      handle: product.handle,
      name: product.name,
      isUnpublished: product.isUnpublished,
      hasLostFormatting: product.hasLostFormatting,
      rows: product.rows,
      action: "update",
      productId: existing.id,
      input: update.input,
      images: hasImages ? [] : product.images,
      removedVariants: update.removed,
      errors: [...product.errors, ...found.errors, ...update.errors],
      warnings,
      importedAt: null,
    };
  });
}

/** Says what the import changes about the products it saves: hidden ones that come in as drafts, and descriptions that lose formatting. */
export function getImportNotices(
  plans: Pick<ImportPlan, "isUnpublished" | "hasLostFormatting">[],
) {
  const notices: string[] = [];
  const hidden = plans.filter((plan) => plan.isUnpublished).length;
  if (hidden > 0) {
    notices.push(
      hidden === 1
        ? "1 active product isn't published to the online store, so it's imported as a draft."
        : `${hidden.toLocaleString("en")} active products aren't published to the online store, so they're imported as drafts.`,
    );
  }
  const converted = plans.filter((plan) => plan.hasLostFormatting).length;
  if (converted > 0) {
    notices.push(
      converted === 1
        ? "1 description has formatting such as bold or lists. It's imported as plain text."
        : `${converted.toLocaleString("en")} descriptions have formatting such as bold or lists. They're imported as plain text.`,
    );
  }
  return notices;
}
