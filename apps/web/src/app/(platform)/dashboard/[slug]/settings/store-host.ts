import { headers } from "next/headers";

import { requireStoreAccess } from "@/lib/store-access";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

export async function getStoreHost(slug: string) {
  const store = await requireStoreAccess(slug, "settings");
  const host = (await headers()).get("host") ?? "";
  const storeUrl = getStoreUrl(store, host, getRootDomain());
  return { store, storeUrl, storeHost: storeUrl.replace(/^https?:\/\//, "") };
}
