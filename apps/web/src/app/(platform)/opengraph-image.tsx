import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import {
  landingHeadline,
  landingHeadlineLines,
} from "@/components/landing/landing-links";
import {
  platformOgColors as colors,
  platformOgFonts as fonts,
  loadOgFonts,
  ogSize,
} from "@/lib/og";
import { paymentCopy } from "@/lib/payment-copy";

const photos = ["mug", "teapot"];
const photoSize = { width: 296, height: 370 };

export const alt = `Skateshop. ${landingHeadline} ${paymentCopy.shareLine}`;
export const size = ogSize;
export const contentType = "image/png";

async function readPhoto(name: string) {
  const file = await readFile(
    join(process.cwd(), "src/app/(platform)/share-image", `${name}.jpg`),
  );
  return `data:image/jpeg;base64,${file.toString("base64")}`;
}

export default async function Image() {
  const [images, loadedFonts] = await Promise.all([
    Promise.all(photos.map(readPhoto)),
    loadOgFonts([
      [fonts.display, `skateshop${landingHeadline}`],
      [fonts.medium, paymentCopy.shareLine],
    ]),
  ]);

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        backgroundColor: colors.background,
        color: colors.foreground,
        fontFamily: fonts.medium.family,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: 820,
          padding: "60px 0 60px 64px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <svg width={38} height={38} viewBox="0 0 22 22">
            <rect
              x="1"
              y="7"
              width="20"
              height="8"
              rx="4"
              fill={colors.foreground}
            />
            <circle cx="6" cy="18.5" r="2" fill={colors.foreground} />
            <circle cx="16" cy="18.5" r="2" fill={colors.foreground} />
          </svg>
          <span
            style={{
              fontFamily: fonts.display.family,
              fontSize: 34,
              letterSpacing: -1,
            }}
          >
            skateshop
          </span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontFamily: fonts.display.family,
              fontSize: 94,
              lineHeight: 0.98,
              letterSpacing: -2.35,
            }}
          >
            {landingHeadlineLines.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </div>
          <div style={{ display: "flex", fontSize: 32, letterSpacing: -0.6 }}>
            {paymentCopy.shareLine}
          </div>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 20,
          position: "absolute",
          left: 860,
          top: -96,
        }}
      >
        {images.map((image, index) => (
          // oxlint-disable-next-line nextjs/no-img-element -- Satori requires plain img elements inside ImageResponse.
          <img
            key={photos[index]}
            src={image}
            alt=""
            {...photoSize}
            style={{ borderRadius: 16 }}
          />
        ))}
      </div>
    </div>,
    { ...size, fonts: loadedFonts },
  );
}
