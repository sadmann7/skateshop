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

export function getStoreBaseUrl(
  slug: string,
  rootDomain = getRootDomain(),
  vercelEnv = process.env.VERCEL_ENV,
) {
  // Cached pages can't read the request host, so deployments without a fixed
  // store subdomain, such as previews and localhost, link through `/s/`.
  const hasStoreSubdomains =
    rootDomain !== "localhost" &&
    vercelEnv !== "preview" &&
    vercelEnv !== "development";
  return hasStoreSubdomains ? `https://${slug}.${rootDomain}` : `/s/${slug}`;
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
