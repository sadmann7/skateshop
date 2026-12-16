import { headers } from "next/headers";

import { requireOwnerStore } from "@/lib/owner-store";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

export async function getStoreHost(slug: string) {
  const store = await requireOwnerStore(slug);
  const host = (await headers()).get("host") ?? "";
  const storeUrl = getStoreUrl(store, host, getRootDomain());
  return { store, storeUrl, storeHost: storeUrl.replace(/^https?:\/\//, "") };
}
