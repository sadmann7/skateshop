import type { DiscountKind } from "@skateshop/db/schema";

const discountCodePattern = /^[A-Z0-9-]{3,32}$/;

export type DiscountCodeError = "unknown" | "expired" | "usedUp" | "minimum";

export interface CartDiscountTerms {
  code: string;
  kind: DiscountKind;
  percentOff: number | null;
  amountOff: number | null;
  minimumAmount: number | null;
}

export function parseDiscountCode(value: unknown) {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return discountCodePattern.test(code) ? code : null;
}

export function getDiscountCodeError(
  code:
    | {
        endedAt: Date | null;
        expiresAt: Date | null;
        deletedAt?: Date | null;
        maxRedemptions: number | null;
        uses: number;
      }
    | undefined,
  now: Date,
): Exclude<DiscountCodeError, "minimum"> | null {
  if (!code || code.deletedAt) return "unknown";
  if (code.endedAt || (code.expiresAt && code.expiresAt <= now)) {
    return "expired";
  }
  if (code.maxRedemptions !== null && code.uses >= code.maxRedemptions) {
    return "usedUp";
  }
  return null;
}

export function getCartDiscount(
  terms: CartDiscountTerms,
  lines: { unitPrice: number; quantity: number }[],
): { amount: number } | { error: "minimum" } {
  const subtotal = lines.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );
  if (terms.minimumAmount !== null && subtotal < terms.minimumAmount) {
    return { error: "minimum" };
  }
  if (terms.kind === "amount") {
    return { amount: Math.min(terms.amountOff ?? 0, subtotal) };
  }
  const amount = lines.reduce(
    (sum, line) =>
      sum +
      Math.round(
        (line.unitPrice * line.quantity * (terms.percentOff ?? 0)) / 100,
      ),
    0,
  );
  return { amount };
}

export type GiftCardError = "giftCardEmpty" | "giftCardDisabled";

export function getGiftCardError(
  card: { currency: string; balance: number; disabledAt: Date | null },
  currency: string,
): GiftCardError | "unknown" | null {
  if (card.currency !== currency) return "unknown";
  if (card.disabledAt) return "giftCardDisabled";
  if (card.balance <= 0) return "giftCardEmpty";
  return null;
}

export function getGiftCardAmount(
  balance: number,
  lines: { unitPrice: number; quantity: number }[],
  addedTax = 0,
) {
  const subtotal = lines.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );
  return Math.max(Math.min(balance, subtotal + addedTax), 0);
}
