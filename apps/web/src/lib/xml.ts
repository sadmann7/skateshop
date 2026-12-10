import { getSiteUrl } from "@/lib/site";

export function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function toAbsoluteUrl(href: string, origin: string | undefined) {
  if (/^https?:\/\//i.test(href)) return href;
  return new URL(href, origin ?? getSiteUrl().origin).href;
}
