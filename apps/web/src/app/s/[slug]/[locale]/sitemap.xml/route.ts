import { connection, NextResponse } from "next/server";

import type { Locale } from "@/lib/locales";

import { getSitemapLanguages } from "@/lib/alternates";
import { getSiteUrl } from "@/lib/site";
import {
  blogPath,
  collectionPath,
  getStorefront,
  getStorePosts,
  getStoreSitemapData,
  mapLocalePaths,
  pagePath,
  postPath,
  productPath,
} from "@/lib/storefront";

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function toAbsoluteUrl(href: string, origin: string | undefined) {
  if (/^https?:\/\//i.test(href)) return href;
  return new URL(href, origin ?? getSiteUrl().origin).href;
}

interface SitemapUrlEntry {
  loc: string;
  lastmod?: string;
  languages?: Record<string, string>;
}

function buildSitemapXml(entries: SitemapUrlEntry[]) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
  ];
  for (const entry of entries) {
    lines.push("  <url>");
    lines.push(`    <loc>${escapeXml(entry.loc)}</loc>`);
    if (entry.lastmod) {
      lines.push(`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`);
    }
    if (entry.languages) {
      for (const [lang, href] of Object.entries(entry.languages)) {
        lines.push(
          `    <xhtml:link rel="alternate" hreflang="${escapeXml(lang)}" href="${escapeXml(href)}" />`,
        );
      }
    }
    lines.push("  </url>");
  }
  lines.push("</urlset>");
  return lines.join("\n");
}

export async function GET(
  _request: Request,
  context: RouteContext<"/s/[slug]/[locale]/sitemap.xml">,
) {
  await connection();
  const { slug, locale } = await context.params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) {
    return new NextResponse("Not found", { status: 404 });
  }

  const [data, posts] = await Promise.all([
    getStoreSitemapData(storefront.store),
    getStorePosts(storefront.store, storefront.store.defaultLocale as Locale),
  ]);
  const { defaultLocale } = storefront.store;

  function toAbsoluteHref(path: string, targetLocale: Locale) {
    return toAbsoluteUrl(
      storefront!.canonicalHref(path, targetLocale),
      storefront!.origin,
    );
  }

  const entries: SitemapUrlEntry[] = [];

  const homePaths = Object.fromEntries(
    storefront.locales.map((storeLocale) => [storeLocale, ""]),
  ) as Partial<Record<Locale, string>>;
  const homeHrefs = mapLocalePaths(homePaths, toAbsoluteHref);
  const homeLanguages = getSitemapLanguages(homeHrefs, defaultLocale);
  for (const storeLocale of storefront.locales) {
    const loc = homeHrefs[storeLocale];
    if (loc) entries.push({ loc, languages: homeLanguages });
  }

  function pushLocalized(
    items: { slugs: Record<string, string>; updatedAt: Date }[],
    toPath: (itemSlug: string) => string,
  ) {
    for (const item of items) {
      const localePaths = Object.fromEntries(
        storefront!.locales.flatMap((storeLocale) => {
          const itemSlug = item.slugs[storeLocale];
          return itemSlug ? [[storeLocale, toPath(itemSlug)]] : [];
        }),
      ) as Partial<Record<Locale, string>>;
      const hrefs = mapLocalePaths(localePaths, toAbsoluteHref);
      const languages = getSitemapLanguages(hrefs, defaultLocale);
      const lastmod = item.updatedAt.toISOString();
      for (const storeLocale of storefront!.locales) {
        const loc = hrefs[storeLocale];
        if (loc) entries.push({ loc, lastmod, languages });
      }
    }
  }

  pushLocalized(data.pages, pagePath);
  if (posts.length > 0) {
    const blogUpdatedAt = new Date(
      Math.max(
        ...posts.flatMap((post) => [
          post.publishedAt.getTime(),
          post.updatedAt.getTime(),
        ]),
      ),
    );
    pushLocalized(
      [
        {
          slugs: Object.fromEntries(
            storefront.locales.map((storeLocale) => [storeLocale, blogPath]),
          ),
          updatedAt: blogUpdatedAt,
        },
      ],
      () => blogPath,
    );
    pushLocalized(posts, postPath);
  }
  pushLocalized(data.collections, collectionPath);
  pushLocalized(data.products, productPath);

  return new NextResponse(buildSitemapXml(entries), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
