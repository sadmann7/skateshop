import { ImageResponse } from "next/og";

import {
  canDrawText,
  getStoreInitial,
  loadStoreOgFonts,
  ogColors,
  ogFonts,
  ogSize,
  OgStoreTile,
  storeImageHeaders,
} from "@/lib/og";
import { getStorefront } from "@/lib/storefront";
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
  const initial = getStoreInitial(store);
  const name = canDrawText(store.name) ? store.name : null;
  const headline =
    (canDrawText(store.description) ? store.description : name) ?? address;
  const label = headline === name ? null : name;
  const headlineSize = headline === address ? 72 : headline === name ? 112 : 68;

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        padding: 72,
        backgroundColor: ogColors.background,
        color: ogColors.foreground,
        fontFamily: ogFonts.wide.family,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <OgStoreTile initial={initial} size={64} />
        {label ? (
          <div
            style={{
              display: "block",
              maxWidth: 960,
              fontSize: 36,
              fontWeight: 800,
              letterSpacing: "-0.03em",
              lineClamp: 1,
            }}
          >
            {label}
          </div>
        ) : null}
      </div>
      <div
        style={{
          display: "block",
          fontSize: headlineSize,
          lineHeight: 1.02,
          fontWeight: 800,
          letterSpacing: "-0.035em",
          lineClamp: 3,
        }}
      >
        {headline}
      </div>
      {headline === address ? (
        <div style={{ display: "flex" }} />
      ) : (
        <div
          style={{
            fontFamily: ogFonts.mono.family,
            fontSize: 24,
            color: ogColors.mutedForeground,
          }}
        >
          {address}
        </div>
      )}
    </div>,
    {
      ...ogSize,
      fonts: await loadStoreOgFonts(
        `${initial}${label ?? ""}${headline}…`,
        address,
      ),
      headers: storeImageHeaders,
    },
  );
}
