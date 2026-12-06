import { ImageResponse } from "next/og";

import {
  loadOgFonts,
  ogColors,
  ogFonts,
  OgLogoMark,
  OgPlyBand,
  ogSize,
} from "@/lib/og";
import { getRootDomain } from "@/lib/tenancy";

const headline = "Open a store on its own subdomain, in its own languages";

export const alt = `Skateshop. ${headline}.`;
export const size = ogSize;
export const contentType = "image/png";

export default async function Image() {
  const address = `yourstore.${getRootDomain()}`;
  const fonts = await loadOgFonts([
    [ogFonts.wide, `skateshop${headline}`],
    [ogFonts.mono, address],
  ]);

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        backgroundColor: ogColors.background,
        color: ogColors.foreground,
        fontFamily: ogFonts.wide.family,
      }}
    >
      <div
        style={{
          display: "flex",
          flex: 1,
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <OgLogoMark size={44} />
          <span
            style={{ fontSize: 32, fontWeight: 800, letterSpacing: "-0.035em" }}
          >
            skateshop
          </span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div
            style={{
              fontSize: 76,
              lineHeight: 1,
              fontWeight: 800,
              letterSpacing: "-0.035em",
              maxWidth: 1056,
            }}
          >
            {headline}
          </div>
          <div
            style={{
              fontFamily: ogFonts.mono.family,
              fontSize: 24,
              color: ogColors.mutedForeground,
            }}
          >
            {address}
          </div>
        </div>
      </div>
      <OgPlyBand height={28} />
    </div>,
    { ...size, fonts },
  );
}
