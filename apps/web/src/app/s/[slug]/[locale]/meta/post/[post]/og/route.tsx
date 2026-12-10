import { getStorefrontPost } from "@skateshop/db/posts";
import { ImageResponse } from "next/og";

import { getDb } from "@/lib/db";
import { getTranslator } from "@/lib/i18n";
import { getDirection } from "@/lib/locales";
import {
  fetchOgImageDataUri,
  getStoreInitial,
  getStoreOgFontFamily,
  getStoreOgPalette,
  hasArabicScript,
  loadStoreOgFonts,
  ogSize,
  OgStoreTile,
  OgText,
  storeImageHeaders,
  storeOgColors,
  storeOgFonts,
} from "@/lib/og";
import { getStorefront } from "@/lib/storefront";
import { decodeSegment, getRootDomain } from "@/lib/tenancy";

import { formatPostDate } from "../../../../blog/post-meta";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/s/[slug]/[locale]/meta/post/[post]/og">,
) {
  const { slug, locale, post: rawPost } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) return new Response(null, { status: 404 });

  const post = await getStorefrontPost(
    await getDb(),
    storefront.store,
    storefront.locale,
    decodeSegment(rawPost),
    new Date(),
  );
  if (!post) return new Response(null, { status: 404 });

  const { store } = storefront;
  const t = getTranslator(storefront.locale);
  const address = `${slug}.${getRootDomain()}`;
  const palette = getStoreOgPalette(store.accentColor);
  const initial = getStoreInitial(store);
  const isRtl = getDirection(storefront.locale) === "rtl";
  const byline = [
    formatPostDate(post.publishedAt, storefront.locale),
    post.authorName ? t("store.blogByAuthor", { author: post.authorName }) : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const [logoDataUri, coverDataUri] = await Promise.all([
    fetchOgImageDataUri(store.logo),
    fetchOgImageDataUri(post.coverImageUrl),
  ]);

  const hasPhoto = Boolean(coverDataUri);
  const isArabicTitle = hasArabicScript(post.title);
  const titleSize = hasPhoto
    ? isArabicTitle
      ? 56
      : post.title.length > 26
        ? 52
        : 64
    : isArabicTitle
      ? 72
      : post.title.length > 30
        ? 68
        : 84;

  const textForFonts = `${initial}${store.name}${post.title}${byline}…`;
  const fonts = await loadStoreOgFonts(textForFonts, address);

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: isRtl ? "row-reverse" : "row",
        justifyContent: "space-between",
        alignItems: "stretch",
        gap: 48,
        width: "100%",
        height: "100%",
        padding: 72,
        backgroundColor: palette.background,
        color: palette.foreground,
        fontFamily: getStoreOgFontFamily(textForFonts),
      }}
    >
      <div
        style={{
          display: "flex",
          flex: 1,
          minWidth: 0,
          flexDirection: "column",
          justifyContent: "space-between",
          alignItems: isRtl ? "flex-end" : "flex-start",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: isRtl ? "row-reverse" : "row",
            alignItems: "center",
            gap: 16,
          }}
        >
          <OgStoreTile
            initial={initial}
            size={52}
            backgroundColor={palette.tileBackground}
            color={palette.tileForeground}
            logoDataUri={logoDataUri}
          />
          <OgText
            text={store.name}
            fontSize={32}
            lineHeight={1.2}
            maxWidth={hasPhoto ? 440 : 960}
            maxLines={1}
            letterSpacing="-0.03em"
            isBlock={false}
          />
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: isRtl ? "flex-end" : "flex-start",
            gap: 20,
            width: "100%",
          }}
        >
          <OgText
            text={post.title}
            fontSize={titleSize}
            lineHeight={isArabicTitle ? 1.25 : 1.08}
            letterSpacing="-0.02em"
          />

          {byline ? (
            <OgText
              text={byline}
              fontSize={28}
              lineHeight={1.2}
              maxLines={1}
              letterSpacing="0em"
              fontWeight={400}
              color={palette.mutedForeground}
            />
          ) : null}
        </div>

        <div
          style={{
            fontFamily: storeOgFonts.body.family,
            fontSize: 22,
            fontWeight: 400,
            color: palette.mutedForeground,
          }}
        >
          {address}
        </div>
      </div>

      {coverDataUri ? (
        <div
          style={{
            display: "flex",
            flexShrink: 0,
            width: 486,
            height: 486,
            borderRadius: 16,
            overflow: "hidden",
            backgroundColor: storeOgColors.tile,
            border: "1px solid rgba(0, 0, 0, 0.08)",
          }}
        >
          {/* oxlint-disable-next-line nextjs/no-img-element -- Satori requires plain img elements inside ImageResponse. */}
          <img
            src={coverDataUri}
            alt=""
            width={486}
            height={486}
            style={{ width: 486, height: 486, objectFit: "cover" }}
          />
        </div>
      ) : null}
    </div>,
    {
      ...ogSize,
      fonts,
      headers: storeImageHeaders,
    },
  );
}
