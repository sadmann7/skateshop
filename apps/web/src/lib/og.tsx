import { cacheLife } from "next/cache";

import {
  type GoogleFont,
  hasArabicScript,
  ogColors,
  splitRtlTokens,
  storeOgColors,
  storeOgFonts,
} from "./og-helpers.ts";

export {
  detectSatoriImageType,
  fetchOgImageDataUri,
  getStoreInitial,
  getStoreOgFontFamily,
  getStoreOgPalette,
  hasArabicScript,
  isAllowedOgImageUrl,
  ogColors,
  ogFonts,
  ogSize,
  platformOgColors,
  platformOgFonts,
  splitRtlTokens,
  storeImageHeaders,
  storeOgColors,
  storeOgFonts,
  type GoogleFont,
  type StoreOgPalette,
} from "./og-helpers.ts";

export function OgLogoMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 22 22">
      <rect
        x="1"
        y="7"
        width="20"
        height="8"
        rx="4"
        fill={ogColors.foreground}
      />
      <circle cx="6" cy="18.5" r="2" fill={ogColors.coping} />
      <circle cx="16" cy="18.5" r="2" fill={ogColors.coping} />
    </svg>
  );
}

export function OgStoreTile({
  initial,
  size,
  backgroundColor = storeOgColors.action,
  color = storeOgColors.actionForeground,
  logoDataUri,
}: {
  initial: string;
  size: number;
  backgroundColor?: string;
  color?: string;
  logoDataUri?: string | null;
}) {
  const borderRadius = Math.round(size * 0.22);

  if (logoDataUri) {
    return (
      <div
        style={{
          display: "flex",
          flexShrink: 0,
          width: size,
          height: size,
          borderRadius,
          overflow: "hidden",
          backgroundColor: storeOgColors.background,
        }}
      >
        {/* oxlint-disable-next-line nextjs/no-img-element -- Satori requires plain img elements inside ImageResponse. */}
        <img
          src={logoDataUri}
          alt=""
          width={size}
          height={size}
          style={{ width: size, height: size, objectFit: "cover" }}
        />
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        width: size,
        height: size,
        borderRadius,
        backgroundColor,
        color,
        fontSize: Math.round(size * 0.52),
        fontWeight: 600,
      }}
    >
      {initial}
    </div>
  );
}

function isRtlToken(token: string | undefined) {
  return (
    hasArabicScript(token) || Boolean(token && /^[.!؟،؛,:;]+$/.test(token))
  );
}

export function OgText({
  text,
  fontSize,
  lineHeight,
  maxWidth,
  maxLines = 3,
  letterSpacing = "-0.02em",
  fontWeight = 600,
  color,
  isBlock = true,
}: {
  text: string;
  fontSize: number;
  lineHeight: number;
  maxWidth?: number;
  maxLines?: number;
  letterSpacing?: string;
  fontWeight?: 400 | 600;
  color?: string;
  isBlock?: boolean;
}) {
  if (!hasArabicScript(text)) {
    return (
      <div
        style={{
          display: "block",
          ...(isBlock ? { width: "100%" } : {}),
          ...(maxWidth ? { maxWidth } : {}),
          ...(color ? { color } : {}),
          fontFamily: storeOgFonts.sans.family,
          fontSize,
          lineHeight,
          fontWeight,
          letterSpacing,
          lineClamp: maxLines,
          wordBreak: "break-word",
        }}
      >
        {text}
      </div>
    );
  }

  // Satori shapes Arabic letters inside each word but lays words out left-to-right, so row-reverse restores RTL reading order.
  const tokens = splitRtlTokens(text);
  const gap = Math.round(fontSize * 0.18);
  // IBM Plex Sans Arabic dots sit well below the baseline and the box clips them.
  const arabicLineHeight = Math.max(lineHeight, 1.6);
  const maxHeight = Math.ceil(fontSize * arabicLineHeight * maxLines);
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row-reverse",
        flexWrap: maxLines > 1 ? "wrap" : "nowrap",
        alignItems: "baseline",
        ...(isBlock ? { width: "100%" } : {}),
        ...(maxWidth ? { maxWidth } : {}),
        ...(color ? { color } : {}),
        maxHeight,
        overflow: "hidden",
        fontFamily: storeOgFonts.arabic.family,
        fontSize,
        lineHeight: arabicLineHeight,
        fontWeight: 600,
      }}
    >
      {tokens.map((token, index) => {
        const next = tokens[index + 1];
        const isPunctuationBefore = Boolean(next && /^[.!؟،,:;]+$/.test(next));
        // Satori already pads Arabic words, so only a Latin neighbour needs a gap.
        const isArabicPair = isRtlToken(token) && isRtlToken(next);
        const hasGap = next && !isPunctuationBefore && !isArabicPair;
        return (
          <span
            key={`${index}-${token}`}
            style={{ marginLeft: hasGap ? gap : 0 }}
          >
            {token}
          </span>
        );
      })}
    </div>
  );
}

const fontTimeout = 3000;

async function loadGoogleFont(font: GoogleFont, text?: string) {
  "use cache";
  cacheLife("max");

  const query = new URLSearchParams({
    family: `${font.family}:${font.axes}`,
    ...(text ? { text } : {}),
  });
  const css = await fetch(`https://fonts.googleapis.com/css2?${query}`, {
    signal: AbortSignal.timeout(fontTimeout),
  }).then((response) => (response.ok ? response.text() : ""));
  const src = /src: url\(([^)]+)\) format\('(?:opentype|truetype)'\)/.exec(
    css,
  )?.[1];
  if (!src) throw new Error(`Could not find ${font.family} for an image.`);

  const response = await fetch(src, {
    signal: AbortSignal.timeout(fontTimeout),
  });
  if (!response.ok) throw new Error(`Could not load ${font.family}.`);
  return {
    name: font.family,
    data: await response.arrayBuffer(),
    weight: font.weight,
    style: "normal" as const,
  };
}

export async function loadOgFonts(fonts: [GoogleFont, string | undefined][]) {
  const loaded = await Promise.all(
    fonts.map(([font, text]) => loadGoogleFont(font, text).catch(() => null)),
  );
  const valid = loaded.filter((font) => font !== null);
  return valid.length > 0 ? valid : undefined;
}

export function loadStoreOgFonts(text: string, bodyText?: string) {
  const requests: [GoogleFont, string | undefined][] = [];
  if (hasArabicScript(text)) {
    // Load the full Arabic face so Google Fonts subsetting keeps contextual shaping glyphs.
    requests.push([storeOgFonts.arabic, undefined]);
  }
  const nonArabicText = text.replace(/[\p{Script=Arabic}]/gu, "").trim();
  if (nonArabicText) requests.push([storeOgFonts.sans, nonArabicText]);
  if (bodyText) requests.push([storeOgFonts.body, bodyText]);
  return loadOgFonts(requests);
}
