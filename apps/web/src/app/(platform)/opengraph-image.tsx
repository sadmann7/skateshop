import { ImageResponse } from "next/og";

import {
  platformOgColors as colors,
  platformOgFonts as fonts,
  loadOgFonts,
  ogSize,
} from "@/lib/og";
import { getRootDomain } from "@/lib/tenancy";

const headline = "A store of your own.";
const points = [
  "On its own address",
  "In the languages its buyers read",
  "Paid into its own Stripe account",
];
const storeName = "Kickflip Supply";
const storeHeadline = "Decks pressed for street.";
const storeProducts = [
  { name: "Classic Deck", price: "$59.99" },
  { name: "Street Wheels", price: "$34.99" },
  { name: "Hollow Trucks", price: "$64.99" },
];
const productText = storeProducts
  .map((product) => `${product.name}${product.price}`)
  .join("");

export const alt = `Skateshop. ${headline} On its own address, in the languages its buyers read, and paid into its own Stripe account.`;
export const size = ogSize;
export const contentType = "image/png";

function getDisplayDomain() {
  const rootDomain = getRootDomain();
  return rootDomain === "localhost" ? "skateshop.dev" : rootDomain;
}

export default async function Image() {
  const address = `kickflip.${getDisplayDomain()}`;
  const loadedFonts = await loadOgFonts([
    [fonts.regular, `${headline}${points.join("")}${productText}`],
    [fonts.medium, `skateshop${storeName}${storeHeadline}K${productText}`],
    [fonts.mono, address],
  ]);

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        backgroundColor: colors.background,
        color: colors.foreground,
        fontFamily: fonts.regular.family,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: 620,
          padding: "64px 0 64px 72px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <svg width={36} height={36} viewBox="0 0 22 22">
            <rect
              x="1"
              y="7"
              width="20"
              height="8"
              rx="4"
              fill={colors.foreground}
            />
            <circle cx="6" cy="18.5" r="2" fill={colors.coping} />
            <circle cx="16" cy="18.5" r="2" fill={colors.coping} />
          </svg>
          <span
            style={{
              fontFamily: fonts.medium.family,
              fontWeight: 500,
              fontSize: 30,
              letterSpacing: -0.9,
            }}
          >
            skateshop
          </span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 36 }}>
          <div
            style={{
              fontSize: 96,
              lineHeight: 0.96,
              letterSpacing: -5.8,
              fontWeight: 400,
            }}
          >
            {headline}
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 8,
              fontSize: 28,
              lineHeight: 1.25,
              letterSpacing: -0.5,
              color: colors.mutedForeground,
            }}
          >
            {points.map((point) => (
              <span key={point}>{point}</span>
            ))}
          </div>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          position: "absolute",
          left: 700,
          top: 96,
          width: 620,
          height: 600,
          borderRadius: 16,
          backgroundColor: colors.card,
          boxShadow: `0 0 0 1px ${colors.ring}, 0 12px 40px rgba(0, 0, 0, 0.08)`,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 20,
            height: 56,
            padding: "0 20px",
            borderBottom: `1px solid ${colors.ring}`,
          }}
        >
          <div style={{ display: "flex", gap: 8 }}>
            {[0, 1, 2].map((dot) => (
              <div
                key={dot}
                style={{
                  width: 13,
                  height: 13,
                  borderRadius: 13,
                  backgroundColor: "#dcdcdc",
                }}
              />
            ))}
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              height: 32,
              padding: "0 14px",
              borderRadius: 8,
              backgroundColor: colors.shade,
              fontFamily: fonts.mono.family,
              fontSize: 18,
              color: colors.mutedForeground,
            }}
          >
            {address}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            height: 64,
            padding: "0 28px",
            fontFamily: fonts.medium.family,
            fontWeight: 500,
            fontSize: 20,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 32,
              height: 32,
              borderRadius: 8,
              backgroundColor: colors.demoAccent,
              fontSize: 17,
            }}
          >
            K
          </div>
          {storeName}
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            height: 210,
            padding: "0 28px 30px",
            backgroundColor: colors.demoAccent,
            fontFamily: fonts.medium.family,
            fontWeight: 500,
            fontSize: 46,
            lineHeight: 1,
            letterSpacing: -2,
          }}
        >
          <div style={{ display: "flex", maxWidth: 360 }}>{storeHeadline}</div>
        </div>
        <div style={{ display: "flex", gap: 16, padding: "24px 28px" }}>
          {storeProducts.map((product) => (
            <div
              key={product.name}
              style={{ display: "flex", flexDirection: "column", width: 140 }}
            >
              <div
                style={{
                  height: 96,
                  borderRadius: 10,
                  backgroundColor: colors.shade,
                }}
              />
              <span
                style={{
                  marginTop: 10,
                  fontFamily: fonts.medium.family,
                  fontWeight: 500,
                  fontSize: 17,
                }}
              >
                {product.name}
              </span>
              <span style={{ fontSize: 17, color: colors.mutedForeground }}>
                {product.price}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>,
    { ...size, fonts: loadedFonts },
  );
}
