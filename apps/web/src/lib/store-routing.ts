import { reservedStoreSlugs } from "@skateshop/db/reserved-store-slugs";

import {
  getCustomDomainHostname,
  getDomainStoreSegment,
  getStorefrontPath,
  getStorePathFromPathname,
  getStoreSegment,
  getStoreSlugFromHost,
  getPreviewStoreOrigin,
  getStoreSubdomainOrigin,
  isRootHostname,
} from "./tenancy.ts";

export type StoreRoute =
  | { type: "store"; pathname: string }
  | { type: "redirect"; url: string }
  | { type: "static" }
  | { type: "platform" }
  | { type: "not-found" };

const storeSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const reservedSlugs = new Set(reservedStoreSlugs);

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

function getStorePathOrigin(
  host: string,
  slug: string,
  rootDomain: string,
  deploymentHostnames: string[],
  isStorePathRedirected: boolean,
) {
  let url: URL;
  try {
    url = new URL(`http://${host}`);
  } catch {
    return null;
  }
  if (!storeSlugPattern.test(slug) || reservedSlugs.has(slug)) return null;

  if (isRootHostname(url.hostname, rootDomain)) {
    if (!isStorePathRedirected) return null;
    const port = url.port ? `:${url.port}` : "";
    return getStoreSubdomainOrigin(slug, rootDomain, port);
  }
  if (url.hostname.endsWith(".vercel.app")) {
    return getPreviewStoreOrigin(slug, [url.hostname, ...deploymentHostnames]);
  }
  return null;
}

export async function resolveStoreRoute({
  host,
  pathname,
  search = "",
  rootDomain,
  deploymentHostnames,
  isStorePathRedirected = false,
  getStoreSlugForDomain,
}: {
  host: string;
  pathname: string;
  search?: string;
  rootDomain: string;
  deploymentHostnames: string[];
  isStorePathRedirected?: boolean;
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
    const origin = getStorePathOrigin(
      host,
      storePath.slug,
      rootDomain,
      deploymentHostnames,
      isStorePathRedirected,
    );
    if (origin) {
      return {
        type: "redirect",
        url: `${origin}${storePath.pathname}${search}`,
      };
    }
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
