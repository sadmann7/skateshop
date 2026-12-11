import type { ShippingRateKind } from "@skateshop/db/schema";

interface Rate {
  amount: number;
  kind: ShippingRateKind;
}

export type ShippingNote =
  | { key: "shippingFree" }
  | { key: "shippingFreeOption" }
  | { key: "shippingFrom"; amount: number }
  | { key: "shippingFromOrPickup"; amount: number }
  | { key: "pickupFree" }
  | { key: "pickupFrom"; amount: number };

// Checkout only collects addresses in the store's own country, so that is all a delivery rate covers.
export function getShippingCountries(
  country: string,
  rates: Pick<Rate, "kind">[],
) {
  const hasDelivery =
    rates.length === 0 || rates.some((rate) => rate.kind === "delivery");
  return hasDelivery ? [country.toUpperCase()] : [];
}

export function formatCountries(countries: string[], locale: string) {
  const names = new Intl.DisplayNames([locale], { type: "region" });
  return new Intl.ListFormat(locale, { type: "conjunction" }).format(
    countries.map((country) => names.of(country) ?? country),
  );
}

function getCheapest(rates: Rate[], kind: ShippingRateKind) {
  let cheapest: Rate | undefined;
  for (const rate of rates) {
    if (rate.kind === kind && (!cheapest || rate.amount < cheapest.amount)) {
      cheapest = rate;
    }
  }
  return cheapest;
}

export function getShippingNote(rates: Rate[]): ShippingNote {
  if (rates.length === 0) return { key: "shippingFree" };
  const delivery = getCheapest(rates, "delivery");
  const pickup = getCheapest(rates, "pickup");
  if (delivery) {
    if (delivery.amount === 0) return { key: "shippingFreeOption" };
    return pickup?.amount === 0
      ? { key: "shippingFromOrPickup", amount: delivery.amount }
      : { key: "shippingFrom", amount: delivery.amount };
  }
  return !pickup || pickup.amount === 0
    ? { key: "pickupFree" }
    : { key: "pickupFrom", amount: pickup.amount };
}

// Stripe Checkout preselects the first option, so pickup never goes first while delivery is offered.
export function sortDeliveryFirst<T extends Pick<Rate, "kind">>(rates: T[]) {
  return [...rates].sort(
    (a, b) => Number(a.kind === "pickup") - Number(b.kind === "pickup"),
  );
}
