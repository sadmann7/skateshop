import type { Database } from "@skateshop/db";

import { consumeRateLimit, type RateLimit } from "@skateshop/db/rate-limits";

export const storeCreationLimit: RateLimit = {
  limit: 5,
  windowSeconds: 60 * 60,
};

export const checkoutLimit: RateLimit = { limit: 10, windowSeconds: 10 * 60 };

export const discountCodeLimit: RateLimit = {
  limit: 20,
  windowSeconds: 10 * 60,
};

export const reviewLimit: RateLimit = { limit: 30, windowSeconds: 60 * 60 };

export const buyerSignInLimit: RateLimit = {
  limit: 10,
  windowSeconds: 15 * 60,
};

export const buyerSignInEmailLimit: RateLimit = {
  limit: 5,
  windowSeconds: 60 * 60,
};

export const platformSignInLimit: RateLimit = {
  limit: 30,
  windowSeconds: 15 * 60,
};

export const platformSignInEmailLimit: RateLimit = {
  limit: 10,
  windowSeconds: 60 * 60,
};

export const buyerCodeCheckLimit: RateLimit = {
  limit: 20,
  windowSeconds: 15 * 60,
};

export const buyerAccountLimit: RateLimit = {
  limit: 60,
  windowSeconds: 10 * 60,
};

const storefrontLimits = {
  search: { limit: 180, windowSeconds: 60 },
  "quick-view": { limit: 120, windowSeconds: 60 },
} satisfies Record<string, RateLimit>;

export async function limitStorefrontRequest(
  db: Database,
  headers: Headers,
  storeId: string,
  endpoint: keyof typeof storefrontLimits,
) {
  const result = await consumeRateLimit(
    db,
    `${endpoint}:${storeId}:${getClientIp(headers)}`,
    storefrontLimits[endpoint],
  );
  if (result.isAllowed) return null;

  return new Response(null, {
    status: 429,
    headers: {
      "Cache-Control": "no-store",
      "Retry-After": String(result.retryAfterSeconds),
    },
  });
}

function expandIpv6(address: string) {
  const [head = "", tail = ""] = address.split("::");
  const headParts = head ? head.split(":") : [];
  const tailParts = tail ? tail.split(":") : [];
  const missing = address.includes("::")
    ? 8 - headParts.length - tailParts.length
    : 0;
  return [...headParts, ...Array<string>(missing).fill("0"), ...tailParts];
}

// These headers can only be trusted behind Vercel, which sets `x-real-ip` and rewrites `x-forwarded-for`. One IPv6 client usually holds a whole /64, so it counts as one.
export function getClientIp(headers: Headers) {
  const address =
    headers.get("x-real-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  if (!address.includes(":") || address.includes(".")) return address;
  const prefix = expandIpv6(address.toLowerCase())
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ""));
  return `${prefix.join(":")}::/64`;
}

export function formatRetryAfter(seconds: number) {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return minutes === 1 ? "a minute" : `${minutes} minutes`;
}
