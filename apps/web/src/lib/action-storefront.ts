import { headers } from "next/headers";

import { getStorefront } from "@/lib/storefront";
import {
  getCustomDomainHostname,
  getDeploymentHostnames,
  getDomainStoreSegment,
  getRootDomain,
  getStoreOrigin,
  getStoreSegment,
} from "@/lib/tenancy";

export async function resolveActionStorefront(
  slug: string,
  localeSegment: string,
) {
  const host = (await headers()).get("host") ?? "";
  const rootDomain = getRootDomain();
  const deploymentHostnames = getDeploymentHostnames();
  const domainHostname = getCustomDomainHostname(
    host,
    rootDomain,
    deploymentHostnames,
  );
  if (domainHostname) {
    const storefront = await getStorefront(
      getDomainStoreSegment(slug, host),
      localeSegment,
    );
    if (storefront?.store.domain?.hostname !== domainHostname) return null;
    return storefront.origin ? { origin: storefront.origin, storefront } : null;
  }

  const origin = getStoreOrigin(host, slug, rootDomain, deploymentHostnames);
  if (!origin) return null;
  const storefront = await getStorefront(
    getStoreSegment(slug, host, rootDomain),
    localeSegment,
  );
  return storefront ? { origin, storefront } : null;
}
