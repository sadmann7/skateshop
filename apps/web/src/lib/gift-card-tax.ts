import type { CheckoutItem } from "@skateshop/db/checkout";
import type { ShippingAddress } from "@skateshop/db/schema";
import type Stripe from "stripe";

import { getTaxBehavior, shippingTaxCode } from "./tax.ts";

export const maxAddressFieldLength = 200;

const requiredAddressFields = ["name", "line1", "city"] as const;

const countriesWithoutPostalCodes = new Set(["AE"]);

export function needsPostalCode(country: string) {
  return !countriesWithoutPostalCodes.has(country.toUpperCase());
}

/** Reads the shipping address the cart asks for when a gift card pays toward an order with tax, or null when a required field is empty. */
export function readShippingAddress(
  formData: FormData,
  country: string,
): ShippingAddress | null {
  const field = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string"
      ? value.trim().slice(0, maxAddressFieldLength)
      : "";
  };
  if (requiredAddressFields.some((name) => !field(name))) return null;
  if (needsPostalCode(country) && !field("postalCode")) return null;
  const line2 = field("line2");
  const state = field("state");
  return {
    name: field("name"),
    line1: field("line1"),
    ...(line2 ? { line2 } : {}),
    city: field("city"),
    ...(state ? { state } : {}),
    postalCode: field("postalCode"),
    country: country.toUpperCase(),
  };
}

export function getTaxCalculationParams(order: {
  currency: string;
  taxCode: string;
  items: Pick<CheckoutItem, "variantId" | "unitPrice" | "quantity">[];
  shippingAmount: number | null;
  address: ShippingAddress;
}): Stripe.Tax.CalculationCreateParams {
  const taxBehavior = getTaxBehavior(order.currency);
  const { address } = order;
  return {
    currency: order.currency,
    line_items: order.items.map((item) => ({
      amount: item.unitPrice * item.quantity,
      quantity: item.quantity,
      reference: item.variantId,
      tax_behavior: taxBehavior,
      tax_code: order.taxCode,
    })),
    ...(order.shippingAmount === null
      ? {}
      : {
          shipping_cost: {
            amount: order.shippingAmount,
            tax_behavior: taxBehavior,
            tax_code: shippingTaxCode,
          },
        }),
    customer_details: {
      address: {
        country: address.country,
        line1: address.line1,
        line2: address.line2 ?? null,
        city: address.city,
        state: address.state ?? null,
        postal_code: address.postalCode,
      },
      address_source: "shipping",
    },
  };
}

export function getCalculatedTax(
  calculation: Pick<
    Stripe.Tax.Calculation,
    "tax_amount_exclusive" | "tax_amount_inclusive" | "shipping_cost"
  > & { id: string },
  currency: string,
) {
  const isAdded = getTaxBehavior(currency) === "exclusive";
  const amount = isAdded
    ? calculation.tax_amount_exclusive
    : calculation.tax_amount_inclusive;
  return {
    calculationId: calculation.id,
    amount,
    itemsAmount: amount - (calculation.shipping_cost?.amount_tax ?? 0),
    isAdded,
  };
}

export function isTaxLocationError(error: unknown) {
  return (
    error instanceof Error &&
    "code" in error &&
    error.code === "customer_tax_location_invalid"
  );
}

/** The part of an order's recorded sale still to reverse: all of it once the order is refunded or canceled, otherwise the gross of what a partial refund paid back, since the gift card keeps its share. */
export function getTaxReversal(order: {
  status: string;
  total: number;
  discountTotal: number;
  giftCardTotal: number;
  refundedAmount: number;
  reversedAmount: number;
}) {
  const saleTotal = order.total + order.discountTotal + order.giftCardTotal;
  const target =
    order.status === "refunded" || order.status === "canceled"
      ? saleTotal
      : order.total > 0
        ? Math.min(
            Math.round((order.refundedAmount * saleTotal) / order.total),
            saleTotal,
          )
        : 0;
  if (target <= order.reversedAmount) return null;
  return {
    target,
    amount: target - order.reversedAmount,
    mode:
      order.reversedAmount === 0 && target === saleTotal
        ? ("full" as const)
        : ("partial" as const),
  };
}
