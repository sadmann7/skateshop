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
