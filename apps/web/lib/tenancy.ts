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

const previewSeparator = "---";

export function getStoreSlugFromHost(
  host: string,
  rootDomain: string,
  deploymentHostnames: string[] = [],
) {
  const hostname = getHostname(host);
  const separatorIndex = hostname.indexOf(previewSeparator);
  if (separatorIndex > 0) {
    const deployment = hostname.slice(separatorIndex + previewSeparator.length);
    return deploymentHostnames.includes(deployment)
      ? hostname.slice(0, separatorIndex)
      : null;
  }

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

  const hostSlug = getStoreSlugFromHost(
    url.host,
    rootDomain,
    deploymentHostnames,
  );
  const isServedHost = hostSlug
    ? hostSlug === slug
    : url.hostname === rootDomain ||
      url.hostname === `www.${rootDomain}` ||
      deploymentHostnames.includes(url.hostname);
  if (!isServedHost) return null;

  const protocol =
    loopbackHostnames.has(url.hostname) || url.hostname.endsWith(".localhost")
      ? "http"
      : "https";
  return `${protocol}://${url.host}`;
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
