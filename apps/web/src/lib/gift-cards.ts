import { maxGiftCardAmounts } from "@skateshop/db/gift-cards";

import {
  formatPriceInput,
  getCurrencyDigits,
  parsePrice,
} from "./product-form.ts";

export const maxGiftCardAmount = 100_000;

export type GiftCardStatus = "active" | "spent" | "disabled";

export function getGiftCardStatus(card: {
  balance: number;
  disabledAt: Date | null;
}): GiftCardStatus {
  if (card.disabledAt) return "disabled";
  return card.balance > 0 ? "active" : "spent";
}

export const giftCardStatusLabels: Record<GiftCardStatus, string> = {
  active: "Active",
  spent: "Spent",
  disabled: "Disabled",
};

/** Reads the amounts an owner typed, separated by spaces, semicolons or a comma and a space and in the store's currency, returning them in minor units, smallest first, or an error to show. */
export function parseGiftCardAmounts(
  value: string,
  currency: string,
): { amounts: number[] } | { error: string } {
  const parts = value
    .split(/,\s+|[\s;]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return { error: "Add at least one amount, such as 25." };
  }

  const amounts = new Set<number>();
  for (const part of parts) {
    const amount = parsePrice(part, currency);
    if (!amount) {
      return { error: `${part} isn't an amount. Use numbers like 25 or 50.` };
    }
    if (amount > maxGiftCardAmount * 10 ** getCurrencyDigits(currency)) {
      return {
        error: `Keep each amount at ${maxGiftCardAmount.toLocaleString("en-US")} or less.`,
      };
    }
    amounts.add(amount);
  }
  if (amounts.size > maxGiftCardAmounts) {
    return { error: `Offer up to ${maxGiftCardAmounts} amounts.` };
  }
  return { amounts: [...amounts].sort((a, b) => a - b) };
}

/** Shows saved amounts in the field an owner edits them in. */
export function formatGiftCardAmountsInput(
  amounts: number[],
  currency: string,
) {
  return amounts
    .map((amount) => formatPriceInput(amount, currency).replace(/\.0+$/, ""))
    .join(" ");
}
