import {
  getCustomDomainHostname,
  getDomainStoreSegment,
  getStorefrontPath,
  getStorePathFromPathname,
  getStoreSegment,
  getStoreSlugFromHost,
} from "./tenancy.ts";

export type StoreRoute =
  | { type: "store"; pathname: string }
  | { type: "static" }
  | { type: "platform" }
  | { type: "not-found" };

const publicImagePrefix = "/images/";

const staticFilePattern =
  /\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)$/;

function storeHostRoute(segment: string, pathname: string): StoreRoute {
  if (pathname.startsWith(publicImagePrefix)) return { type: "static" };
  if (pathname === "/favicon.ico") {
    return {
      type: "store",
      pathname: getStorefrontPath(segment, "/meta/icon"),
    };
  }
  return { type: "store", pathname: getStorefrontPath(segment, pathname) };
}

/** Decides which store, if any, serves a request, without touching the database. */
export async function resolveStoreRoute({
  host,
  pathname,
  rootDomain,
  deploymentHostnames,
  getStoreSlugForDomain,
}: {
  host: string;
  pathname: string;
  rootDomain: string;
  deploymentHostnames: string[];
  getStoreSlugForDomain: (hostname: string) => Promise<string | null>;
}): Promise<StoreRoute> {
  const slug = getStoreSlugFromHost(host, rootDomain);
  if (slug) {
    return storeHostRoute(getStoreSegment(slug, host, rootDomain), pathname);
  }

  const domainHostname = getCustomDomainHostname(
    host,
    rootDomain,
    deploymentHostnames,
  );
  if (domainHostname) {
    const domainSlug = await getStoreSlugForDomain(domainHostname);
    if (!domainSlug) return { type: "not-found" };
    return storeHostRoute(getDomainStoreSegment(domainSlug, host), pathname);
  }

  if (pathname === "/favicon.ico") return { type: "static" };

  const storePath = getStorePathFromPathname(pathname);
  if (storePath) {
    return {
      type: "store",
      pathname: getStorefrontPath(
        getStoreSegment(storePath.slug, host, rootDomain),
        storePath.pathname,
      ),
    };
  }

  if (staticFilePattern.test(pathname)) return { type: "static" };
  return { type: "platform" };
}

const tenantHeaderPattern = /^x-(?:tenant|store|skateshop)(?:-|$)/i;

// The store comes from the host alone. Nothing reads these headers today, and
// stripping them keeps a later reader from trusting one a visitor sent.
export function withoutTenantHeaders(headers: Headers) {
  const names = [...headers.keys()].filter((name) =>
    tenantHeaderPattern.test(name),
  );
  if (names.length === 0) return null;

  const stripped = new Headers(headers);
  for (const name of names) stripped.delete(name);
  return stripped;
}
