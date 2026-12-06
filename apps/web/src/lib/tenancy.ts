import { isLocale } from "./locales.ts";

export const defaultLocaleSegment = "default";

export function getRootDomain() {
  return process.env.ROOT_DOMAIN || "localhost";
}

export function getHostname(host: string) {
  try {
    return new URL(`http://${host}`).hostname;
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
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ].filter((hostname): hostname is string => Boolean(hostname));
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

export function getStoreUrl(slug: string, host: string, rootDomain: string) {
  let url: URL;
  try {
    url = new URL(`http://${host}`);
  } catch {
    return `/s/${slug}`;
  }
  if (url.hostname !== rootDomain && url.hostname !== `www.${rootDomain}`) {
    return `/s/${slug}`;
  }

  const port = url.port ? `:${url.port}` : "";
  return `${getProtocol(rootDomain)}://${slug}.${rootDomain}${port}`;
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
  if (url.hostname === rootDomain || url.hostname === `www.${rootDomain}`) {
    return `${slug}--root${port}`;
  }
  return `${slug}--path`;
}

const storeSegmentPattern =
  /^([a-z0-9]+(?:-[a-z0-9]+)*)--(sub|root|path)(?:-(\d+))?$/;

export function parseStoreSegment(
  segment: string,
  rootDomain = getRootDomain(),
) {
  const match = storeSegmentPattern.exec(decodeSegment(segment));
  if (!match?.[1] || !match[2]) return null;

  const [, slug, form, portNumber] = match;
  const port = portNumber ? `:${portNumber}` : "";
  const protocol = getProtocol(rootDomain);
  const storeOrigin = `${protocol}://${slug}.${rootDomain}${port}`;
  if (form === "sub") {
    return { slug, basePath: "", canonicalBase: "", origin: storeOrigin };
  }

  const basePath = `/s/${slug}`;
  if (form === "root") {
    return {
      slug,
      basePath,
      canonicalBase: storeOrigin,
      origin: `${protocol}://${rootDomain}${port}`,
    };
  }
  return { slug, basePath, canonicalBase: basePath, origin: undefined };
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
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
