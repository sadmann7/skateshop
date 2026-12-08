import type Stripe from "stripe";

export const taxCodes = [
  { value: "txcd_99999999", label: "General goods" },
  { value: "txcd_30071000", label: "Sports equipment" },
  { value: "txcd_30011000", label: "Clothing and footwear" },
  { value: "txcd_30060010", label: "Accessories" },
] as const;

export const defaultTaxCode = taxCodes[0].value;

export const shippingTaxCode = "txcd_92010001";

export type StripeTaxStatus = "ready" | "needsSetup" | "unknown";

export function isTaxCode(value: unknown): value is string {
  return taxCodes.some((code) => code.value === value);
}

export function getTaxBehavior(
  currency: string,
): Stripe.Checkout.SessionCreateParams.LineItem.PriceData.TaxBehavior {
  // Matches Stripe's "inferred by currency" default: prices in USD and CAD leave tax out, others include it.
  return currency === "usd" || currency === "cad" ? "exclusive" : "inclusive";
}

export function getStripeTaxStatus(
  settings: Pick<Stripe.Tax.Settings, "status">,
  activeRegistrations: number,
): StripeTaxStatus {
  return settings.status === "active" && activeRegistrations > 0
    ? "ready"
    : "needsSetup";
}
