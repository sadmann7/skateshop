import { connection, NextResponse } from "next/server";

import { isLocale } from "@/lib/locales";
import { getSiteUrl } from "@/lib/site";
import { getStorefront } from "@/lib/storefront";

function toAbsoluteUrl(href: string, origin: string | undefined) {
  if (/^https?:\/\//i.test(href)) return href;
  return new URL(href, origin ?? getSiteUrl().origin).href;
}

export async function GET(
  _request: Request,
  context: RouteContext<"/s/[slug]/[locale]/robots.txt">,
) {
  await connection();
  const { slug, locale } = await context.params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) {
    return new NextResponse("Not found", { status: 404 });
  }

  const defaultLocale = isLocale(storefront.store.defaultLocale)
    ? storefront.store.defaultLocale
    : storefront.locale;
  const sitemapUrl = toAbsoluteUrl(
    storefront.canonicalHref("/sitemap.xml", defaultLocale),
    storefront.origin,
  );
  const body = `User-agent: *\nAllow: /\nSitemap: ${sitemapUrl}\n`;

  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
