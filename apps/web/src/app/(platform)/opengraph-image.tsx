import { ImageResponse } from "next/og";

import {
  loadOgFonts,
  OgLogoMark,
  ogSize,
  platformOgColors,
  platformOgFonts,
} from "@/lib/og";
import { getRootDomain } from "@/lib/tenancy";

const headline = "Every shop gets its own corner of the internet.";
const leadPrimary = "Its own subdomain, its languages,";
const leadSecondary = "and its own Stripe account.";

export const alt = `Skateshop. ${headline}`;
export const size = ogSize;
export const contentType = "image/png";

export default async function Image() {
  const domain = getRootDomain();
  const fonts = await loadOgFonts([
    [platformOgFonts.regular, `${headline}${leadPrimary} ${leadSecondary}`],
    [platformOgFonts.medium, "skateshop"],
    [platformOgFonts.mono, domain],
  ]);

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        position: "relative",
        width: "100%",
        height: "100%",
        backgroundColor: platformOgColors.background,
        color: platformOgColors.foreground,
        fontFamily: platformOgFonts.regular.family,
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 640,
          top: 95,
          width: 520,
          height: 440,
          borderRadius: "50%",
          backgroundImage: `radial-gradient(circle, ${platformOgColors.card} 0%, ${platformOgColors.card} 35%, ${platformOgColors.background}00 72%)`,
        }}
      />

      <div
        style={{
          position: "absolute",
          left: 72,
          top: 64,
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        <OgLogoMark
          size={36}
          foreground={platformOgColors.foreground}
          coping={platformOgColors.coping}
        />
        <span
          style={{
            fontSize: 30,
            lineHeight: "36px",
            fontWeight: 500,
            letterSpacing: "-0.03em",
            color: platformOgColors.foreground,
          }}
        >
          skateshop
        </span>
      </div>

      <div
        style={{
          position: "absolute",
          right: 72,
          top: 72,
          fontFamily: platformOgFonts.mono.family,
          fontSize: 20,
          lineHeight: "28px",
          fontWeight: 400,
          color: platformOgColors.mutedForeground,
        }}
      >
        {domain}
      </div>

      <div
        style={{
          position: "absolute",
          left: 72,
          top: 196,
          width: 620,
          fontSize: 72,
          lineHeight: "72px",
          fontWeight: 400,
          letterSpacing: "-0.06em",
          color: platformOgColors.foreground,
        }}
      >
        {headline}
      </div>

      <div
        style={{
          position: "absolute",
          left: 72,
          top: 516,
          width: 760,
          display: "flex",
          fontSize: 24,
          lineHeight: "32px",
          fontWeight: 400,
          color: platformOgColors.mutedForeground,
        }}
      >
        <span style={{ color: platformOgColors.foreground }}>
          {`${leadPrimary}\u00A0`}
        </span>
        <span>{leadSecondary}</span>
      </div>

      <div
        style={{
          position: "absolute",
          left: 760,
          top: 226,
          display: "flex",
        }}
      >
        <svg width="320" height="180" viewBox="0 0 22 12.4">
          <rect
            x="1"
            y="0.5"
            width="20"
            height="8"
            rx="4"
            fill={platformOgColors.foreground}
          />
          <circle cx="6" cy="10.4" r="1.9" fill={platformOgColors.foreground} />
          <circle
            cx="16"
            cy="10.4"
            r="1.9"
            fill={platformOgColors.foreground}
          />
        </svg>
      </div>
    </div>,
    { ...size, fonts },
  );
}
