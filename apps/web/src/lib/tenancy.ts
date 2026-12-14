import { env } from "@skateshop/env/server";

import { isLocale } from "./locales.ts";

export const defaultLocaleSegment = "default";

export function getRootDomain() {
  return env.ROOT_DOMAIN ?? "localhost";
}

export function getHostname(host: string) {
  try {
    return new URL(`http://${host}`).hostname.replace(/\.$/, "");
  } catch {
    return "";
  }
}

export function getStoreSlugFromHost(host: string, rootDomain: string) {
  const hostname = getHostname(host);
  const suffix = `.${rootDomain}`;
  if (!hostname.endsWith(suffix) || hostname === `www${suffix}`) return null;

  return hostname.slice(0, -suffix.length);
}

const loopbackHostnames = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function getDeploymentHostnames() {
  return [
    env.VERCEL_URL,
    env.VERCEL_BRANCH_URL,
    env.VERCEL_PROJECT_PRODUCTION_URL,
  ].filter((hostname): hostname is string => Boolean(hostname));
}

export function isPlatformHostname(
  hostname: string,
  rootDomain: string,
  deploymentHostnames: string[],
) {
  return (
    hostname === rootDomain ||
    hostname === `www.${rootDomain}` ||
    loopbackHostnames.has(hostname) ||
    hostname.endsWith(".vercel.app") ||
    deploymentHostnames.includes(hostname)
  );
}

export function getCustomDomainHostname(
  host: string,
  rootDomain: string,
  deploymentHostnames: string[],
) {
  const hostname = getHostname(host);
  if (
    !hostname.includes(".") ||
    hostname.startsWith("[") ||
    /^[\d.]+$/.test(hostname) ||
    hostname.endsWith(`.${rootDomain}`) ||
    isPlatformHostname(hostname, rootDomain, deploymentHostnames)
  ) {
    return null;
  }
  return hostname;
}

export function getStoreOrigin(
  host: string,
  slug: string,
  rootDomain: string,
  deploymentHostnames: string[],
) {
  let url: URL;
  try {
    url = new URL(`http://${host}`);
  } catch {
    return null;
  }
  if (url.username || url.password || url.pathname !== "/") return null;

  const hostSlug = getStoreSlugFromHost(url.host, rootDomain);
  const isServedHost = hostSlug
    ? hostSlug === slug
    : url.hostname === rootDomain ||
      url.hostname === `www.${rootDomain}` ||
      deploymentHostnames.includes(url.hostname);
  if (!isServedHost) return null;

  return `${getProtocol(url.hostname)}://${url.host}`;
}

function getProtocol(hostname: string) {
  return loopbackHostnames.has(hostname) || hostname.endsWith(".localhost")
    ? "http"
    : "https";
}

export function isStorePathRedirectEnabled() {
  return env.REDIRECT_STORE_PATHS === "true";
}

export function isRootHostname(hostname: string, rootDomain: string) {
  return hostname === rootDomain || hostname === `www.${rootDomain}`;
}

export function getStoreSubdomainOrigin(
  slug: string,
  rootDomain: string,
  port = "",
) {
  return `${getProtocol(rootDomain)}://${slug}.${rootDomain}${port}`;
}

export function getStoreHostname(
  store: {
    slug: string;
    domain: { hostname: string; isVerified: boolean } | null;
  },
  rootDomain = getRootDomain(),
) {
  return store.domain?.isVerified
    ? store.domain.hostname
    : `${store.slug}.${rootDomain}`;
}

export interface StoreAddress {
  slug: string;
  verifiedDomain?: string | null;
}

export function getStoreUrl(
  store: StoreAddress,
  host: string,
  rootDomain: string,
) {
  let url: URL;
  try {
    url = new URL(`http://${host}`);
  } catch {
    return `/s/${store.slug}`;
  }
  if (!isRootHostname(url.hostname, rootDomain)) return `/s/${store.slug}`;

  const port = url.port ? `:${url.port}` : "";
  if (store.verifiedDomain) {
    return `${getProtocol(rootDomain)}://${store.verifiedDomain}${port}`;
  }
  return getStoreSubdomainOrigin(store.slug, rootDomain, port);
}

// Cached store pages can't read the request host, so the proxy writes the link
// form it implies into the slug segment, and each form is cached on its own.
// Store slugs never contain `--`, which separates the two.
export function getStoreSegment(
  slug: string,
  host: string,
  rootDomain: string,
) {
  let url: URL;
  try {
    url = new URL(`http://${host}`);
  } catch {
    return `${slug}--path`;
  }
  const port = url.port ? `-${url.port}` : "";
  if (getStoreSlugFromHost(url.host, rootDomain) === slug) {
    return `${slug}--sub${port}`;
  }
  if (isRootHostname(url.hostname, rootDomain)) {
    return `${slug}--root${port}`;
  }
  return `${slug}--path`;
}

export function getDomainStoreSegment(slug: string, host: string) {
  let port = "";
  try {
    const url = new URL(`http://${host}`);
    port = url.port ? `-${url.port}` : "";
  } catch {}
  return `${slug}--domain${port}`;
}

const storeSegmentPattern =
  /^([a-z0-9]+(?:-[a-z0-9]+)*)--(sub|root|path|domain)(?:-(\d+))?$/;

export function parseStoreSegment(
  segment: string,
  rootDomain = getRootDomain(),
) {
  const match = storeSegmentPattern.exec(decodeSegment(segment));
  if (!match?.[1] || !match[2]) return null;

  const [, slug, form, portNumber] = match;
  const port = portNumber ? `:${portNumber}` : "";
  const storeOrigin = getStoreSubdomainOrigin(slug, rootDomain, port);
  if (form === "domain") {
    return {
      slug,
      form,
      port,
      basePath: "",
      canonicalBase: "",
      origin: undefined,
    } satisfies StoreLinks;
  }
  if (form === "sub") {
    return {
      slug,
      form,
      port,
      basePath: "",
      canonicalBase: "",
      origin: storeOrigin,
    } satisfies StoreLinks;
  }

  const basePath = `/s/${slug}`;
  if (form === "root") {
    return {
      slug,
      form,
      port,
      basePath,
      canonicalBase: storeOrigin,
      origin: `${getProtocol(rootDomain)}://${rootDomain}${port}`,
    } satisfies StoreLinks;
  }
  return {
    slug,
    form: "path",
    port,
    basePath,
    canonicalBase: basePath,
    origin: undefined,
  } satisfies StoreLinks;
}

export interface StoreLinks {
  slug: string;
  form: "sub" | "root" | "path" | "domain";
  port: string;
  basePath: string;
  canonicalBase: string;
  origin: string | undefined;
}

// A verified domain is the store's canonical address on every host. A request
// on a domain renders only while the store holds one, and the proxy's route
// cache can still send a just-removed domain here for up to a minute.
export function applyStoreDomain(
  links: StoreLinks,
  domain: { hostname: string; isVerified: boolean } | null,
  rootDomain = getRootDomain(),
): StoreLinks | null {
  if (!domain) return links.form === "domain" ? null : links;

  const domainOrigin = `${getProtocol(rootDomain)}://${domain.hostname}${links.port}`;
  const canonicalBase = domain.isVerified ? domainOrigin : links.canonicalBase;
  if (links.form === "domain") {
    return { ...links, canonicalBase, origin: domainOrigin };
  }
  return { ...links, canonicalBase };
}

export function getStorePathFromPathname(pathname: string) {
  const match = /^\/s\/([^/]+)(\/.*)?$/.exec(pathname);
  if (!match?.[1]) return null;

  return { slug: match[1], pathname: match[2] ?? "/" };
}

export function getStorefrontPath(slug: string, pathname: string) {
  const segments = pathname.split("/").filter(Boolean);
  const [first] = segments;
  if (first === undefined || !isLocale(first)) {
    segments.unshift(defaultLocaleSegment);
  }

  return ["", "s", slug, ...segments].join("/");
}

export function decodeSegment(segment: string) {
  try {
    return decodeURIComponent(segment).normalize("NFC");
  } catch {
    return segment;
  }
}
