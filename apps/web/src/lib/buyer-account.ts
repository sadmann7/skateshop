import { formatCityLine } from "./orders.ts";

export const accountPath = "/account";

const returnPaths: Record<string, string> = { cart: "/cart" };

export function getAccountReturnPath(next: string) {
  return returnPaths[next] ?? accountPath;
}

export function formatAddressLines(address: {
  name: string;
  line1: string;
  line2?: string | null;
  city: string;
  state?: string | null;
  postalCode: string;
  country: string;
}) {
  return [
    address.name,
    [address.line1, address.line2].filter(Boolean).join(", "),
    formatCityLine({
      city: address.city,
      state: address.state ?? undefined,
      postalCode: address.postalCode,
      country: address.country,
    }),
  ].filter(Boolean);
}
