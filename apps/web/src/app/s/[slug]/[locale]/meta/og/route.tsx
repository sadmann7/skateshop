import { ImageResponse } from "next/og";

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
  storeOgFonts,
} from "@/lib/og";
import { getStorefront, getStoreHomeSections } from "@/lib/storefront";
import { getRootDomain } from "@/lib/tenancy";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/s/[slug]/[locale]/meta/og">,
) {
  const { slug, locale } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) return new Response(null, { status: 404 });

  const { store } = storefront;
  const address = `${slug}.${getRootDomain()}`;
  const palette = getStoreOgPalette(store.accentColor);
  const initial = getStoreInitial(store);
  const sections = await getStoreHomeSections(store, storefront.locale);
  const cover = sections.find((section) => section.kind === "cover");
  const headline = cover?.heading?.value ?? store.name;
  const isRtl = getDirection(storefront.locale) === "rtl";
  const isArabicHeadline = hasArabicScript(headline);
  const showNameInHeader = headline !== store.name;
  const headlineSize = isArabicHeadline
    ? headline.length > 34
      ? 68
      : 84
    : headline.length > 38
      ? 72
      : 92;

  const textForFonts = `${initial}${showNameInHeader ? store.name : ""}${headline}…`;
  const [logoDataUri, fonts] = await Promise.all([
    fetchOgImageDataUri(store.logo),
    loadStoreOgFonts(textForFonts, address),
  ]);

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        alignItems: isRtl ? "flex-end" : "flex-start",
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
          flexDirection: isRtl ? "row-reverse" : "row",
          alignItems: "center",
          gap: 16,
        }}
      >
        <OgStoreTile
          initial={initial}
          size={56}
          backgroundColor={palette.tileBackground}
          color={palette.tileForeground}
          logoDataUri={logoDataUri}
        />
        {showNameInHeader ? (
          <OgText
            text={store.name}
            fontSize={36}
            lineHeight={1.2}
            maxWidth={960}
            maxLines={1}
            letterSpacing="-0.03em"
            isBlock={false}
          />
        ) : null}
      </div>

      <OgText
        text={headline}
        fontSize={headlineSize}
        lineHeight={isArabicHeadline ? 1.25 : 1.06}
        letterSpacing="0em"
        maxWidth={1056}
      />

      <div
        style={{
          fontFamily: storeOgFonts.body.family,
          fontSize: 24,
          fontWeight: 400,
          color: palette.mutedForeground,
        }}
      >
        {address}
      </div>
    </div>,
    {
      ...ogSize,
      fonts,
      headers: storeImageHeaders,
    },
  );
}
