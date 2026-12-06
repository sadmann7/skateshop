import {
  hasArabicScript,
  ogColors,
  ogFonts,
  splitRtlTokens,
} from "./og-helpers.ts";

export {
  detectSatoriImageType,
  fetchOgImageDataUri,
  getStoreInitial,
  getStoreOgFontFamily,
  getStoreOgPalette,
  hasArabicScript,
  isAllowedOgImageUrl,
  loadOgFonts,
  loadStoreOgFonts,
  ogColors,
  ogFonts,
  ogSize,
  splitRtlTokens,
  storeImageHeaders,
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
  backgroundColor = ogColors.foreground,
  color = ogColors.background,
  logoDataUri,
}: {
  initial: string;
  size: number;
  backgroundColor?: string;
  color?: string;
  logoDataUri?: string | null;
}) {
  const borderRadius = Math.round(size / 4);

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
          backgroundColor: "#ffffff",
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
        fontSize: Math.round(size * 0.54),
        fontWeight: 800,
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
  letterSpacing = "-0.04em",
  color,
  isBlock = true,
}: {
  text: string;
  fontSize: number;
  lineHeight: number;
  maxWidth?: number;
  maxLines?: number;
  letterSpacing?: string;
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
          fontFamily: ogFonts.wide.family,
          fontSize,
          lineHeight,
          fontWeight: 800,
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
        fontFamily: ogFonts.arabic.family,
        fontSize,
        lineHeight: arabicLineHeight,
        fontWeight: 700,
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
