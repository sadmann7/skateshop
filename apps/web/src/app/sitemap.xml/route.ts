import { listSubdomainSitemapStores } from "@skateshop/db/storefront";
import { cacheLife } from "next/cache";
import { connection, NextResponse } from "next/server";

import { getDb } from "@/lib/db";
import { getSiteUrl } from "@/lib/site";
import { getRootDomain, getStoreSubdomainOrigin } from "@/lib/tenancy";
import { escapeXml } from "@/lib/xml";

interface SitemapRef {
  loc: string;
  lastmod?: string;
}

async function getSitemapStores() {
  "use cache";
  cacheLife("hours");
  return listSubdomainSitemapStores(await getDb());
}

function buildSitemapIndexXml(sitemaps: SitemapRef[]) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];
  for (const sitemap of sitemaps) {
    lines.push("  <sitemap>");
    lines.push(`    <loc>${escapeXml(sitemap.loc)}</loc>`);
    if (sitemap.lastmod) {
      lines.push(`    <lastmod>${escapeXml(sitemap.lastmod)}</lastmod>`);
    }
    lines.push("  </sitemap>");
  }
  lines.push("</sitemapindex>");
  return lines.join("\n");
}

// Google accepts these cross-host entries because a Domain property in Search Console covers every store subdomain.
export async function GET() {
  await connection();
  const siteUrl = getSiteUrl();
  const rootDomain = getRootDomain();
  const port = siteUrl.port ? `:${siteUrl.port}` : "";
  const stores = await getSitemapStores();

  const sitemaps: SitemapRef[] = [
    { loc: new URL("/sitemap-home.xml", siteUrl).href },
    ...stores.map((store) => ({
      loc: `${getStoreSubdomainOrigin(store.slug, rootDomain, port)}/sitemap.xml`,
      lastmod: store.updatedAt.toISOString(),
    })),
  ];

  return new NextResponse(buildSitemapIndexXml(sitemaps), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
