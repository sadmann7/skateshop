import type {
  InventoryChange,
  InventoryChangeError,
  InventoryChangeResult,
  InventoryItem,
} from "@skateshop/db/inventory";

import { getCurrencyDigits, parsePrice } from "./product-form.ts";

export const maxInventory = 1_000_000;
export const maxSkuLength = 64;

interface SavedValues {
  sku: string;
  price: number;
  inventory: number;
}

export interface InventoryRow {
  id: string;
  productId: string;
  productName: string;
  name: string;
  sku: string;
  price: number | null;
  inventory: number | null;
  /** The values last loaded or saved, in the grid's units, to tell which rows changed. */
  saved: SavedValues;
  error: string | null;
  isSaved: boolean;
}

export type InventoryRowStatus = "unchanged" | "edited" | "saved" | "error";

const saveErrors: Record<InventoryChangeError, string> = {
  "not-found": "This variant was removed. Reload.",
  "sku-taken": "Another variant uses this SKU.",
  "stock-changed": "Stock sold meanwhile; this would go below 0.",
};

function toMainUnit(amount: number, currency: string) {
  return amount / 10 ** getCurrencyDigits(currency);
}

export function toInventoryRows(
  items: InventoryItem[],
  currency: string,
): InventoryRow[] {
  return items.map((item) => {
    const saved = {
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
      saved,
      error: null,
      isSaved: false,
    };
  });
}

export function getIsRowEdited(row: InventoryRow) {
  return (
    row.sku.trim() !== row.saved.sku ||
    row.price !== row.saved.price ||
    row.inventory !== row.saved.inventory
  );
}

export function getRowStatusText(row: InventoryRow) {
  const status = getRowStatus(row);
  if (status === "error") return row.error ?? "";
  if (status === "edited") return "Edited";
  return status === "saved" ? "Saved" : "";
}

export function getRowStatus(row: InventoryRow): InventoryRowStatus {
  if (row.error) return "error";
  if (getIsRowEdited(row)) return "edited";
  return row.isSaved ? "saved" : "unchanged";
}

/** Reads a price pasted or typed in the currency's main unit, such as "$24.99" or "24,99", or returns undefined to skip it. */
export function parseGridPrice(text: string, currency: string) {
  if (/[-(]/.test(text)) return undefined;
  const amount = parsePrice(text.replaceAll(/[^\d.,]/g, ""), currency);
  return amount === null ? undefined : toMainUnit(amount, currency);
}

/** Reads a whole, non-negative stock count, or returns undefined to skip it. */
export function parseGridStock(text: string) {
  const normalized = text.replaceAll(/[\s,]/g, "");
  if (!/^\d+$/.test(normalized)) return undefined;
  const value = Number(normalized);
  return value <= maxInventory ? value : undefined;
}

function getPriceAmount(price: number | null, currency: string) {
  if (price === null || !Number.isFinite(price) || price < 0) return null;
  return parsePrice(price.toFixed(getCurrencyDigits(currency)), currency);
}

function getRowError(row: InventoryRow, currency: string) {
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
  const errors = new Map<string, string>();

  for (const row of rows) {
    if (!getIsRowEdited(row)) continue;
    const error = getRowError(row, currency);
    if (error) {
      errors.set(row.id, error);
      continue;
    }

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

  return { changes, errors };
}

/** Marks each row saved or failed, taking saved rows' values from the database since checkout can change stock meanwhile. */
export function applyInventoryResults(
  rows: InventoryRow[],
  results: InventoryChangeResult[],
  errors: Map<string, string>,
  currency: string,
): InventoryRow[] {
  const resultById = new Map(
    results.map((result) => [result.variantId, result]),
  );

  return rows.map((row) => {
    const error = errors.get(row.id);
    if (error) return { ...row, error, isSaved: false };

    const result = resultById.get(row.id);
    if (!result) return row;
    if (result.error) {
      return { ...row, error: saveErrors[result.error], isSaved: false };
    }

    const saved = {
      sku: result.sku ?? "",
      price: toMainUnit(result.price, currency),
      inventory: result.inventory,
    };
    return { ...row, ...saved, saved, error: null, isSaved: true };
  });
}
