import {
  getStoreBrandInitial,
  resolveAccentContrast,
} from "./store-branding.ts";

export const ogSize = { width: 1200, height: 630 };

export const ogColors = {
  background: "#f2f3f0",
  foreground: "#18191c",
  mutedForeground: "#585b5f",
  coping: "#e14c2f",
};

export interface GoogleFont {
  family: string;
  axes: string;
  weight: 400 | 500 | 600 | 700 | 800;
}

export const ogFonts = {
  wide: {
    family: "Archivo",
    axes: "wdth,wght@125,800",
    weight: 800,
  },
  mono: {
    family: "Geist Mono",
    axes: "wght@500",
    weight: 500,
  },
  arabic: {
    family: "IBM Plex Sans Arabic",
    axes: "wght@700",
    weight: 700,
  },
} satisfies Record<string, GoogleFont>;

const fontTimeout = 3000;
const imageTimeout = 3000;
const maxOgImageBytes = 4 * 1024 * 1024;

async function loadGoogleFont(font: GoogleFont, text?: string) {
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
  if (!src) return null;

  const response = await fetch(src, {
    signal: AbortSignal.timeout(fontTimeout),
  });
  if (!response.ok) return null;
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

const arabicScriptPattern = /[\p{Script=Arabic}]/u;

export function hasArabicScript(text: string | null | undefined) {
  return Boolean(text && arabicScriptPattern.test(text));
}

export function loadStoreOgFonts(text: string, monoText?: string) {
  const requests: [GoogleFont, string | undefined][] = [];
  if (hasArabicScript(text)) {
    // Load the full Arabic face so Google Fonts subsetting keeps contextual shaping glyphs.
    requests.push([ogFonts.arabic, undefined]);
  }
  const nonArabicText = text.replace(/[\p{Script=Arabic}]/gu, "").trim();
  if (nonArabicText) requests.push([ogFonts.wide, nonArabicText]);
  if (monoText) requests.push([ogFonts.mono, monoText]);
  return loadOgFonts(requests);
}

export function splitRtlTokens(text: string) {
  const tokens: string[] = [];
  let isPreviousLtr = false;
  for (const word of text.trim().split(/\s+/)) {
    if (!word) continue;
    const trailing = /[.!؟،,:;]+$/.exec(word)?.[0] ?? "";
    const punctuation = trailing.length < word.length ? trailing : "";
    const body = word.slice(0, word.length - punctuation.length);
    const isLtr = !arabicScriptPattern.test(body);
    if (isLtr && isPreviousLtr) {
      tokens[tokens.length - 1] += ` ${body}`;
    } else {
      tokens.push(body);
    }
    if (punctuation) tokens.push(punctuation);
    isPreviousLtr = isLtr && !punctuation;
  }
  return tokens;
}

export function getStoreOgFontFamily(text: string) {
  return hasArabicScript(text)
    ? `${ogFonts.arabic.family}, ${ogFonts.wide.family}`
    : ogFonts.wide.family;
}

export const storeImageHeaders = {
  "cache-control":
    "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
};

export interface StoreOgPalette {
  background: string;
  foreground: string;
  mutedForeground: string;
  tileBackground: string;
  tileForeground: string;
}

export function getStoreOgPalette(
  accentColor: string | null | undefined,
): StoreOgPalette {
  const contrast = accentColor ? resolveAccentContrast(accentColor) : null;
  if (!contrast?.isAccessible) {
    return {
      background: ogColors.background,
      foreground: ogColors.foreground,
      mutedForeground: ogColors.mutedForeground,
      tileBackground: ogColors.foreground,
      tileForeground: ogColors.background,
    };
  }

  const usesDarkInk = contrast.tone === "dark";
  return {
    background: contrast.hex,
    foreground: usesDarkInk ? ogColors.foreground : "#ffffff",
    mutedForeground: usesDarkInk
      ? "rgba(24, 25, 28, 0.72)"
      : "rgba(255, 255, 255, 0.8)",
    tileBackground: usesDarkInk ? ogColors.foreground : "#ffffff",
    tileForeground: contrast.hex,
  };
}

export function getStoreInitial(store: { name: string; slug: string }) {
  return getStoreBrandInitial(store);
}

function getUploadthingAppId() {
  const token = process.env.UPLOADTHING_TOKEN;
  if (!token) return null;
  try {
    const { appId } = JSON.parse(Buffer.from(token, "base64").toString("utf8"));
    return typeof appId === "string" && appId.length > 0
      ? appId.toLowerCase()
      : null;
  } catch {
    return null;
  }
}

export function isAllowedOgImageUrl(
  rawUrl: string,
  appId = getUploadthingAppId(),
) {
  if (!appId) return false;
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  const expectedOrigin = `https://${appId.toLowerCase()}.ufs.sh`;
  return (
    url.origin === expectedOrigin && url.href.startsWith(`${expectedOrigin}/f/`)
  );
}

export function detectSatoriImageType(
  bytes: Uint8Array,
): "image/png" | "image/jpeg" | null {
  if (
    bytes.byteLength >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.byteLength >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  return null;
}

async function readBoundedBytes(response: Response, limit: number) {
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > limit) return null;

  const reader = response.body?.getReader();
  if (!reader) return null;

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  if (total === 0) return null;
  return Buffer.concat(chunks, total);
}

export async function fetchOgImageDataUri(
  url: string | null | undefined,
): Promise<string | null> {
  if (!url || !isAllowedOgImageUrl(url)) return null;
  try {
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(imageTimeout),
    });
    if (!response.ok) return null;

    const buffer = await readBoundedBytes(response, maxOgImageBytes);
    if (!buffer) return null;
    const detectedType = detectSatoriImageType(buffer);
    if (!detectedType) return null;

    return `data:${detectedType};base64,${buffer.toString("base64")}`;
  } catch {
    return null;
  }
}
