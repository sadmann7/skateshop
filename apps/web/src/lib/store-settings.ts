import { maxLineQuantity } from "./cart-limits.ts";
import { maxLowStockLevel } from "./low-stock.ts";
import { isTaxCode } from "./tax.ts";

export interface TaxSettingsInput {
  isTaxEnabled: boolean;
  taxCode: string;
}

export interface EmailAlertsInput {
  hasAbandonedCartReminders: boolean;
  lowStockThreshold: number | null;
}

type Parsed<T> =
  | { value?: T; error?: undefined }
  | { value?: undefined; error: string };

export function parseTaxSettings(formData: FormData): Parsed<TaxSettingsInput> {
  if (!formData.has("isTaxEnabled")) return {};
  const taxCode = formData.get("taxCode");
  if (!isTaxCode(taxCode)) return { error: "Pick what your store sells." };
  return {
    value: { isTaxEnabled: formData.get("isTaxEnabled") === "true", taxCode },
  };
}

export function parseEmailAlerts(formData: FormData): Parsed<EmailAlertsInput> {
  if (!formData.has("hasAbandonedCartReminders")) return {};
  const hasAbandonedCartReminders =
    formData.get("hasAbandonedCartReminders") === "true";
  if (formData.get("hasLowStockAlerts") !== "true") {
    return { value: { hasAbandonedCartReminders, lowStockThreshold: null } };
  }
  const text = formData.get("lowStockThreshold");
  const threshold = Number(text);
  if (
    typeof text !== "string" ||
    !/^\d+$/.test(text.trim()) ||
    threshold < 1 ||
    threshold > maxLowStockLevel
  ) {
    return {
      error: `Pick a stock level from 1 to ${maxLowStockLevel.toLocaleString("en")}.`,
    };
  }
  return { value: { hasAbandonedCartReminders, lowStockThreshold: threshold } };
}

export function parseLineQuantityLimit(formData: FormData): Parsed<number> {
  if (!formData.has("lineQuantityLimit")) return {};
  const text = formData.get("lineQuantityLimit");
  const limit = Number(text);
  if (
    typeof text !== "string" ||
    !/^\d+$/.test(text.trim()) ||
    limit < 1 ||
    limit > maxLineQuantity
  ) {
    return { error: `Pick a limit from 1 to ${maxLineQuantity}.` };
  }
  return { value: limit };
}
