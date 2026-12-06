import { ImageResponse } from "next/og";

import {
  getStoreInitial,
  loadStoreOgFonts,
  ogFonts,
  OgStoreTile,
  storeImageHeaders,
} from "@/lib/og";
import { getStorefront } from "@/lib/storefront";

const size = 64;

export async function GET(
  _request: Request,
  { params }: RouteContext<"/s/[slug]/[locale]/meta/icon">,
) {
  const { slug, locale } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) return new Response(null, { status: 404 });

  const initial = getStoreInitial(storefront.store);
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        fontFamily: ogFonts.wide.family,
      }}
    >
      <OgStoreTile initial={initial} size={size} />
    </div>,
    {
      width: size,
      height: size,
      fonts: await loadStoreOgFonts(initial),
      headers: storeImageHeaders,
    },
  );
}
