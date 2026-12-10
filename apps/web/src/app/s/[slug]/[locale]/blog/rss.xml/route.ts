import { connection, NextResponse } from "next/server";

import { getTranslator } from "@/lib/i18n";
import {
  blogFeedPath,
  blogPath,
  getStorefront,
  getStorePosts,
  postPath,
} from "@/lib/storefront";
import { escapeXml, toAbsoluteUrl } from "@/lib/xml";

const maxFeedItems = 20;

export async function GET(
  _request: Request,
  context: RouteContext<"/s/[slug]/[locale]/blog/rss.xml">,
) {
  await connection();
  const { slug, locale } = await context.params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) {
    return new NextResponse("Not found", { status: 404 });
  }

  const { store } = storefront;
  const t = getTranslator(storefront.locale);
  const posts = (await getStorePosts(store, storefront.locale)).slice(
    0,
    maxFeedItems,
  );
  const toUrl = (path: string) =>
    toAbsoluteUrl(storefront.canonicalHref(path), storefront.origin);
  const title = t("store.blogFeed", { store: store.name });

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    "  <channel>",
    `    <title>${escapeXml(title)}</title>`,
    `    <link>${escapeXml(toUrl(blogPath))}</link>`,
    `    <description>${escapeXml(store.description || title)}</description>`,
    `    <language>${escapeXml(storefront.locale)}</language>`,
    `    <atom:link href="${escapeXml(toUrl(blogFeedPath))}" rel="self" type="application/rss+xml" />`,
  ];
  const [latest] = posts;
  if (latest) {
    lines.push(
      `    <lastBuildDate>${latest.publishedAt.toUTCString()}</lastBuildDate>`,
    );
  }
  for (const post of posts) {
    const link = toUrl(postPath(post.slug));
    lines.push("    <item>");
    lines.push(`      <title>${escapeXml(post.title)}</title>`);
    lines.push(`      <link>${escapeXml(link)}</link>`);
    lines.push(`      <guid isPermaLink="true">${escapeXml(link)}</guid>`);
    lines.push(`      <pubDate>${post.publishedAt.toUTCString()}</pubDate>`);
    if (post.excerpt) {
      lines.push(`      <description>${escapeXml(post.excerpt)}</description>`);
    }
    if (post.authorName) {
      lines.push(
        `      <dc:creator>${escapeXml(post.authorName)}</dc:creator>`,
      );
    }
    for (const tag of post.tags) {
      lines.push(`      <category>${escapeXml(tag)}</category>`);
    }
    lines.push("    </item>");
  }
  lines.push("  </channel>", "</rss>");

  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300",
    },
  });
}
