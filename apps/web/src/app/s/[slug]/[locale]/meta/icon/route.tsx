import { ImageResponse } from "next/og";

import {
  fetchOgImageDataUri,
  getStoreInitial,
  getStoreOgFontFamily,
  loadStoreOgFonts,
  OgStoreTile,
  storeImageHeaders,
  storeOgColors,
} from "@/lib/og";
import { resolveAccentContrast } from "@/lib/store-branding";
import { getStorefront } from "@/lib/storefront";

const size = 64;

export async function GET(
  _request: Request,
  { params }: RouteContext<"/s/[slug]/[locale]/meta/icon">,
) {
  const { slug, locale } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) return new Response(null, { status: 404 });

  const { store } = storefront;
  const logoDataUri = await fetchOgImageDataUri(store.logo);
  const initial = getStoreInitial(store);
  const contrast = store.accentColor
    ? resolveAccentContrast(store.accentColor)
    : null;
  const backgroundColor = contrast?.isAccessible
    ? contrast.hex
    : storeOgColors.action;
  const color = contrast?.isAccessible
    ? contrast.foreground
    : storeOgColors.actionForeground;

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        fontFamily: getStoreOgFontFamily(initial),
      }}
    >
      <OgStoreTile
        initial={initial}
        size={size}
        backgroundColor={backgroundColor}
        color={color}
        logoDataUri={logoDataUri}
      />
    </div>,
    {
      width: size,
      height: size,
      fonts: logoDataUri ? undefined : await loadStoreOgFonts(initial),
      headers: storeImageHeaders,
    },
  );
}
