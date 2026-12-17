import { getBuyerBySession } from "@skateshop/db/buyers";
import { env } from "@skateshop/env/server";
import { cookies } from "next/headers";
import { cache } from "react";

import { getDb } from "@/lib/db";

// Host-only and named per store, like the cart cookie, so one session works on a store's subdomain, its own domain or the /s/<slug> path, and never reaches another store.
export function getBuyerCookieName(storeId: string) {
  return `buyer_${storeId}`;
}

export const getSignedInBuyer = cache(async (storeId: string) => {
  const cookieStore = await cookies();
  const token = cookieStore.get(getBuyerCookieName(storeId))?.value;
  if (!token) return null;
  return getBuyerBySession(await getDb(), storeId, token);
});

export async function readBuyerSessionToken(storeId: string) {
  return (await cookies()).get(getBuyerCookieName(storeId))?.value ?? null;
}

export async function writeBuyerSession(
  storeId: string,
  token: string,
  expiresAt: Date,
) {
  (await cookies()).set(getBuyerCookieName(storeId), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearBuyerSession(storeId: string) {
  (await cookies()).delete(getBuyerCookieName(storeId));
}
