import type { RateLimit } from "@skateshop/db/rate-limits";

export const storeCreationLimit: RateLimit = {
  limit: 5,
  windowSeconds: 60 * 60,
};

export const checkoutLimit: RateLimit = { limit: 10, windowSeconds: 10 * 60 };

// Vercel sets `x-real-ip` itself, so a client can't choose its own bucket there.
export function getClientIp(headers: Headers) {
  return (
    headers.get("x-real-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export function formatRetryAfter(seconds: number) {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return minutes === 1 ? "a minute" : `${minutes} minutes`;
}
