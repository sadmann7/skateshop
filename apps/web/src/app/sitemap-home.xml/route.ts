import { NextResponse } from "next/server";

import { getSiteUrl } from "@/lib/site";
import { escapeXml } from "@/lib/xml";

export function GET() {
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    "  <url>",
    `    <loc>${escapeXml(getSiteUrl().href)}</loc>`,
    "    <changefreq>weekly</changefreq>",
    "    <priority>1</priority>",
    "  </url>",
    "</urlset>",
  ].join("\n");

  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
