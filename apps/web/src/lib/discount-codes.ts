import type { DiscountTerms } from "@skateshop/db/discounts";
import type { DiscountKind } from "@skateshop/db/schema";
import type Stripe from "stripe";

import { formatPrice } from "./format.ts";
import { parsePrice } from "./product-form.ts";
import { getNextDayStart, parseTimeZone } from "./time-zone.ts";

const codePattern = /^[A-Z0-9-]{3,32}$/;
const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/;
const maxRedemptionLimit = 1_000_000;

export type DiscountField =
  | "code"
  | "value"
  | "minimumAmount"
  | "maxRedemptions"
  | "endsOn";

export type DiscountFormErrors = Partial<
  Record<DiscountField | "form", string>
>;

export interface DiscountFormValues {
  code: string;
  kind: string;
  value: string;
  minimumAmount: string;
  maxRedemptions: string;
  endsOn: string;
  timeZone: string;
}

export function normalizeDiscountCode(code: string) {
  return code.trim().toUpperCase();
}

function parseEndsOn(endsOn: string, timeZone: string) {
  const match = datePattern.exec(endsOn);
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  if (!year || !month || !day) return null;
  const utcMidnight = Date.UTC(year, month - 1, day);
  const date = new Date(utcMidnight);
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return new Date(getNextDayStart(utcMidnight, parseTimeZone(timeZone)));
}

export function parseDiscountForm(
  values: DiscountFormValues,
  currency: string,
  now: Date,
): { terms: DiscountTerms } | { errors: DiscountFormErrors } {
  const errors: DiscountFormErrors = {};
  const code = normalizeDiscountCode(values.code);
  if (!code) errors.code = "Enter a code, such as SPRING20.";
  else if (!codePattern.test(code)) {
    errors.code = "Use 3 to 32 letters, numbers or dashes, without spaces.";
  }

  const kind: DiscountKind = values.kind === "amount" ? "amount" : "percent";
  let percentOff: number | null = null;
  let amountOff: number | null = null;
  if (kind === "percent") {
    const percent = Number(values.value.trim().replace(/%$/, ""));
    if (!Number.isInteger(percent) || percent < 1 || percent > 100) {
      errors.value = "Enter a whole percentage from 1 to 100.";
    } else {
      percentOff = percent;
    }
  } else {
    const amount = parsePrice(values.value, currency);
    if (!amount) errors.value = "Enter an amount above 0, such as 5.";
    else amountOff = amount;
  }

  let minimumAmount: number | null = null;
  if (values.minimumAmount.trim()) {
    minimumAmount = parsePrice(values.minimumAmount, currency);
    if (!minimumAmount) {
      errors.minimumAmount = "Enter an amount above 0, or leave it empty.";
    }
  }

  let maxRedemptions: number | null = null;
  if (values.maxRedemptions.trim()) {
    maxRedemptions = Number(values.maxRedemptions.trim());
    if (
      !Number.isInteger(maxRedemptions) ||
      maxRedemptions < 1 ||
      maxRedemptions > maxRedemptionLimit
    ) {
      errors.maxRedemptions =
        "Enter a whole number of uses, or leave it empty.";
    }
  }

  let expiresAt: Date | null = null;
  if (values.endsOn) {
    expiresAt = parseEndsOn(values.endsOn, values.timeZone);
    if (!expiresAt) errors.endsOn = "Pick a date, or leave it empty.";
    else if (expiresAt <= now) errors.endsOn = "Pick today or a later date.";
  }

  if (Object.keys(errors).length > 0) return { errors };
  return {
    terms: {
      code,
      kind,
      percentOff,
      amountOff,
      currency,
      minimumAmount,
      maxRedemptions,
      expiresAt,
    },
  };
}

export function getUsedLimitError(maxRedemptions: number | null, uses: number) {
  if (maxRedemptions === null || maxRedemptions > uses) return null;
  return `Buyers have used it ${uses === 1 ? "once" : `${uses} times`}. Set a limit above ${uses}, or leave it empty.`;
}

export function getCouponParams(
  terms: DiscountTerms,
): Stripe.CouponCreateParams {
  return terms.kind === "percent"
    ? { duration: "once", name: terms.code, percent_off: terms.percentOff ?? 0 }
    : {
        duration: "once",
        name: terms.code,
        amount_off: terms.amountOff ?? 0,
        currency: terms.currency,
      };
}

/** Builds the promotion code for a coupon, counting uses the code had before an edit against its limit. */
export function getPromotionCodeParams(
  terms: DiscountTerms,
  discount: { id: string; couponId: string; uses: number },
): Stripe.PromotionCodeCreateParams {
  const { uses } = discount;
  return {
    promotion: { type: "coupon", coupon: discount.couponId },
    code: terms.code,
    metadata: { discountCodeId: discount.id },
    ...(terms.maxRedemptions !== null
      ? { max_redemptions: terms.maxRedemptions - uses }
      : {}),
    ...(terms.expiresAt
      ? { expires_at: Math.floor(terms.expiresAt.getTime() / 1000) }
      : {}),
    ...(terms.minimumAmount !== null
      ? {
          restrictions: {
            minimum_amount: terms.minimumAmount,
            minimum_amount_currency: terms.currency,
          },
        }
      : {}),
  };
}

export type DiscountStatus = "active" | "usedUp" | "expired" | "ended";

export function getDiscountStatus(
  code: {
    endedAt: Date | null;
    expiresAt: Date | null;
    maxRedemptions: number | null;
    uses: number;
  },
  now: Date,
): DiscountStatus {
  if (code.endedAt) return "ended";
  if (code.maxRedemptions !== null && code.uses >= code.maxRedemptions) {
    return "usedUp";
  }
  if (code.expiresAt && code.expiresAt <= now) return "expired";
  return "active";
}

export const discountStatusLabels: Record<DiscountStatus, string> = {
  active: "Active",
  usedUp: "Used up",
  expired: "Expired",
  ended: "Ended",
};

export function formatDiscountValue(code: {
  kind: DiscountKind;
  percentOff: number | null;
  amountOff: number | null;
  currency: string;
}) {
  return code.kind === "percent"
    ? `${code.percentOff ?? 0}% off`
    : `${formatPrice(code.amountOff ?? 0, code.currency, "en")} off`;
}

/** Shows the last day a code works, in a time zone, as the yyyy-mm-dd a date field takes. */
export function getEndsOn(expiresAt: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(expiresAt.getTime() - 1));
}
