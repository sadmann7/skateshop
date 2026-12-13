import type {
  InventoryChange,
  InventoryChangeError,
  InventoryChangeResult,
  InventoryCollection,
  InventoryItem,
  InventoryProductStatus,
  ProductStatusChange,
  ProductStatusResult,
} from "@skateshop/db/inventory";
import type { CellChange } from "@skateshop/ui/lib/data-grid-types";

import {
  getCurrencyDigits,
  parseGroupedInteger,
  parsePrice,
} from "./product-form.ts";

export const maxInventory = 1_000_000;
export const maxSkuLength = 64;
// The same level as the store overview's low-stock list and the storefront's "only a few left" badge.
export const lowStockLevel = 5;

interface SavedValues {
  status: InventoryProductStatus;
  sku: string;
  price: number;
  inventory: number;
}

export interface InventoryRow {
  id: string;
  productId: string;
  productName: string;
  /** The product's status, the same on every row of the product. */
  status: InventoryProductStatus | null;
  name: string;
  sku: string;
  price: number | null;
  inventory: number | null;
  collectionIds: string[];
  /** The values last loaded or saved, in the grid's units, to tell which rows changed. */
  saved: SavedValues;
  error: string | null;
  /** Set when the last save left stock at a number other than the one typed. */
  notice: string | null;
  isSaved: boolean;
  /** Whether the row keeps its place in view until the filters next change, once edited. */
  isTouched: boolean;
}

export type InventoryRowSaveState =
  | "unchanged"
  | "edited"
  | "saved"
  | "changed"
  | "error";

export interface InventoryFilter {
  id: string;
  value: unknown;
}

export const productStatusOptions = [
  { label: "Active", value: "active" },
  { label: "Draft", value: "draft" },
] satisfies { label: string; value: InventoryProductStatus }[];

const productNotFoundError = "This product was archived or removed. Reload.";

const saveErrors: Record<InventoryChangeError, string> = {
  "not-found": "This variant was removed. Reload.",
  "sku-taken": "Another variant uses this SKU.",
  "stock-changed": "Stock sold meanwhile. Reload to see it.",
};

function toMainUnit(amount: number, currency: string) {
  return amount / 10 ** getCurrencyDigits(currency);
}

export const stockFilterOptions = [
  { label: "Out of stock", value: "out" },
  { label: `Low stock (1–${lowStockLevel})`, value: "low" },
];

export function toInventoryRows(
  items: InventoryItem[],
  currency: string,
  collections: Pick<InventoryCollection, "id" | "productIds">[] = [],
): InventoryRow[] {
  const collectionIdsByProduct = new Map<string, string[]>();
  for (const collection of collections) {
    for (const productId of collection.productIds) {
      collectionIdsByProduct.set(productId, [
        ...(collectionIdsByProduct.get(productId) ?? []),
        collection.id,
      ]);
    }
  }

  return items.map((item) => {
    const saved = {
      status: getProductStatus(item.productStatus) ?? "draft",
      sku: item.sku ?? "",
      price: toMainUnit(item.price, currency),
      inventory: item.inventory,
    };
    return {
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      name: item.name,
      ...saved,
      collectionIds: collectionIdsByProduct.get(item.productId) ?? [],
      saved,
      error: null,
      notice: null,
      isSaved: false,
      isTouched: false,
    };
  });
}

export function getProductStatus(
  value: unknown,
): InventoryProductStatus | null {
  return value === "active" || value === "draft" ? value : null;
}

/** Marks the edited rows unsaved, and gives a status edited on one row to every row of its product, since status belongs to the product. */
export function applyInventoryEdits(
  rows: InventoryRow[],
  changes: CellChange[],
): InventoryRow[] {
  const productIdByRowId = new Map(rows.map((row) => [row.id, row.productId]));
  const changedIds = new Set(changes.map((change) => change.rowId));
  const statusByProductId = new Map<string, InventoryRow["status"]>();
  for (const change of changes) {
    const productId = productIdByRowId.get(change.rowId);
    if (change.columnId !== "status" || productId === undefined) continue;
    statusByProductId.set(
      productId,
      getProductStatus(change.newValue) ??
        getProductStatus(change.previousValue),
    );
  }

  return rows.map((row) => {
    const hasStatusChange = statusByProductId.has(row.productId);
    if (!changedIds.has(row.id) && !hasStatusChange) return row;
    const status = hasStatusChange
      ? (statusByProductId.get(row.productId) ?? null)
      : row.status;
    return {
      ...row,
      status,
      error: null,
      notice: null,
      isSaved: false,
      isTouched: true,
    };
  });
}

export function getIsRowEdited(row: InventoryRow) {
  return row.status !== row.saved.status || getIsVariantEdited(row);
}

function getIsVariantEdited(row: InventoryRow) {
  return (
    row.sku.trim() !== row.saved.sku ||
    row.price !== row.saved.price ||
    row.inventory !== row.saved.inventory
  );
}

export function getRowSaveStateText(row: InventoryRow) {
  const status = getRowSaveState(row);
  if (status === "error") return row.error ?? "";
  if (status === "changed") return row.notice ?? "";
  if (status === "edited") return "Edited";
  return status === "saved" ? "Saved" : "";
}

export function getRowSaveState(row: InventoryRow): InventoryRowSaveState {
  if (row.error) return "error";
  if (getIsRowEdited(row)) return "edited";
  if (!row.isSaved) return "unchanged";
  return row.notice ? "changed" : "saved";
}

export function getStockLevel(inventory: number | null) {
  if (inventory === null) return null;
  if (inventory <= 0) return "out";
  return inventory <= lowStockLevel ? "low" : "in";
}

const filterMatchers = new Map<
  string,
  (row: InventoryRow, values: unknown[]) => boolean
>([
  [
    "product",
    (row, values) => row.collectionIds.some((id) => values.includes(id)),
  ],
  ["inventory", (row, values) => values.includes(getStockLevel(row.inventory))],
  ["status", (row, values) => values.includes(row.status)],
]);

export function getRowMatchesFilters(
  row: InventoryRow,
  filters: InventoryFilter[],
) {
  return filters.every((filter) => {
    const match = filterMatchers.get(filter.id);
    const values = Array.isArray(filter.value) ? filter.value : [];
    return !match || values.length === 0 || match(row, values);
  });
}

/** Keeps touched rows, edited rows and rows with a failed save in view whatever the filters, so a filter never hides work that isn't saved. */
export function getIsRowShown(row: InventoryRow, filters: InventoryFilter[]) {
  const state = getRowSaveState(row);
  return (
    row.isTouched ||
    state === "edited" ||
    state === "error" ||
    getRowMatchesFilters(row, filters)
  );
}

/** Lets rows with nothing left to save leave the view once the filters change, keeping the rest. */
export function untouchSettledRows(rows: InventoryRow[]): InventoryRow[] {
  return rows.map((row) => {
    const isTouched = ["edited", "error"].includes(getRowSaveState(row));
    return row.isTouched === isTouched ? row : { ...row, isTouched };
  });
}

/** Reads a price pasted or typed in the currency's main unit, such as "$24.99" or "24,99", or returns undefined to skip it. */
export function parseGridPrice(text: string, currency: string) {
  let input = text.trim();
  if (/[^\d.,\s]/.test(input)) {
    const tokens = [currency.toUpperCase()];
    for (const locale of [undefined, "en-US"]) {
      const symbol = new Intl.NumberFormat(locale, {
        style: "currency",
        currency,
      })
        .formatToParts(0)
        .find((part) => part.type === "currency")?.value;
      if (symbol) tokens.push(symbol);
      if (symbol?.endsWith("$")) tokens.push("$");
    }
    for (const token of tokens.sort((a, b) => b.length - a.length)) {
      if (input.startsWith(token)) {
        input = input.slice(token.length);
        break;
      }
      if (input.endsWith(token)) {
        input = input.slice(0, -token.length);
        break;
      }
    }
  }
  const amount = parsePrice(input, currency);
  return amount === null ? undefined : toMainUnit(amount, currency);
}

/** Reads a whole stock count, or a change to the cell's stock such as "+10" or "−3", or returns undefined to skip it. Counts out of range come back for the row to flag. */
export function parseGridStock(text: string, previousValue?: unknown) {
  const input = text.trim();
  const sign = input.match(/^[+\-\u2212]/)?.[0];
  const amount = parseGroupedInteger(
    sign ? input.slice(1).trimStart() : input,
    ",",
  );
  if (amount === null) return undefined;
  if (!sign) return amount;
  const base = typeof previousValue === "number" ? previousValue : 0;
  return sign === "+" ? base + amount : base - amount;
}

function getPriceAmount(price: number | null, currency: string) {
  if (price === null || !Number.isFinite(price) || price < 0) return null;
  return parsePrice(price.toFixed(getCurrencyDigits(currency)), currency);
}

function getRowError(row: InventoryRow, currency: string) {
  if (row.status === null) return "Choose Active or Draft.";
  if (row.sku.trim().length > maxSkuLength) {
    return `Keep the SKU to ${maxSkuLength} characters.`;
  }
  if (getPriceAmount(row.price, currency) === null) {
    return "Enter a price, such as 24.99.";
  }
  const { inventory } = row;
  if (
    inventory === null ||
    !Number.isInteger(inventory) ||
    inventory < 0 ||
    inventory > maxInventory
  ) {
    return "Enter stock as a whole number, 0 or more.";
  }
  return null;
}

/** Turns the edited rows into the changes to save, and flags the rows that can't be saved as typed. */
export function getInventoryChanges(rows: InventoryRow[], currency: string) {
  const changes: InventoryChange[] = [];
  const statusChanges = new Map<string, ProductStatusChange>();
  const errors = new Map<string, string>();

  for (const row of rows) {
    if (!getIsRowEdited(row)) continue;
    const error = getRowError(row, currency);
    if (error) {
      errors.set(row.id, error);
      continue;
    }
    if (row.status !== null && row.status !== row.saved.status) {
      statusChanges.set(row.productId, {
        productId: row.productId,
        status: row.status,
      });
    }
    if (!getIsVariantEdited(row)) continue;

    const change: InventoryChange = { variantId: row.id };
    const sku = row.sku.trim();
    if (sku !== row.saved.sku) change.sku = sku || null;
    if (row.price !== row.saved.price) {
      change.price = getPriceAmount(row.price, currency) ?? 0;
    }
    if (row.inventory !== row.saved.inventory) {
      change.inventory = {
        loaded: row.saved.inventory,
        value: row.inventory ?? 0,
      };
    }
    changes.push(change);
  }

  return { changes, statusChanges: [...statusChanges.values()], errors };
}

/** Marks each row saved or failed, taking saved rows' values from the database since checkout and other editors can change stock meanwhile, and notes the rows whose stock ended at a number other than the one typed. */
export function applyInventoryResults(
  rows: InventoryRow[],
  {
    results,
    statusResults,
    errors,
  }: {
    results: InventoryChangeResult[];
    statusResults: ProductStatusResult[];
    errors: Map<string, string>;
  },
  currency: string,
): InventoryRow[] {
  const resultById = new Map(
    results.map((result) => [result.variantId, result]),
  );
  const statusResultById = new Map(
    statusResults.map((result) => [result.productId, result]),
  );

  return rows.map((current) => {
    let row = current.notice ? { ...current, notice: null } : current;
    const statusResult = statusResultById.get(row.productId);
    if (statusResult && !statusResult.error) {
      const saved = { ...row.saved, status: statusResult.status };
      row = { ...row, status: statusResult.status, saved, isSaved: true };
    }

    const result = resultById.get(row.id);
    const error = errors.get(row.id);
    if (error) {
      row = { ...row, error, isSaved: false };
    } else if (result?.error) {
      row = { ...row, error: saveErrors[result.error], isSaved: false };
    } else if (result) {
      const saved = {
        ...row.saved,
        sku: result.sku ?? "",
        price: toMainUnit(result.price, currency),
        inventory: result.inventory,
      };
      const isStockChanged =
        row.inventory !== row.saved.inventory &&
        row.inventory !== result.inventory;
      row = {
        ...row,
        sku: saved.sku,
        price: saved.price,
        inventory: saved.inventory,
        saved,
        error: null,
        notice: isStockChanged
          ? `Stock changed to ${result.inventory} while you edited.`
          : null,
        isSaved: true,
      };
    }

    return statusResult?.error
      ? { ...row, error: productNotFoundError, isSaved: false }
      : row;
  });
}
