import { env } from "@skateshop/env/server";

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

export const storeOgColors = {
  background: "#ffffff",
  tile: "#f4f4f5",
  foreground: "#18181b",
  mutedForeground: "#71717a",
  action: "#000000",
  actionForeground: "#ffffff",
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

export const storeOgFonts = {
  sans: {
    family: "Geist",
    axes: "wght@600",
    weight: 600,
  },
  body: {
    family: "Geist",
    axes: "wght@400",
    weight: 400,
  },
  arabic: {
    family: "IBM Plex Sans Arabic",
    axes: "wght@600",
    weight: 600,
  },
} satisfies Record<string, GoogleFont>;

export const platformOgColors = {
  background: "#fafafa",
  card: "#ffffff",
  foreground: "#171717",
  mutedForeground: "#666666",
  ring: "rgba(0, 0, 0, 0.08)",
  shade: "#f2f2f2",
  demoAccent: "#ffc800",
  coping: "#e14c2f",
};

export const platformOgFonts = {
  regular: { family: "Geist", axes: "wght@400", weight: 400 },
  medium: { family: "Geist", axes: "wght@500", weight: 500 },
  mono: { family: "Geist Mono", axes: "wght@400", weight: 400 },
} satisfies Record<string, GoogleFont>;

const imageTimeout = 3000;
const maxOgImageBytes = 4 * 1024 * 1024;

const arabicScriptPattern = /[\p{Script=Arabic}]/u;

export function hasArabicScript(text: string | null | undefined) {
  return Boolean(text && arabicScriptPattern.test(text));
}

export function splitRtlTokens(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const tokens: string[] = [];
  for (let index = 0; index < words.length;) {
    let token = words[index++]!;
    if (!arabicScriptPattern.test(token)) {
      while (index < words.length && !arabicScriptPattern.test(words[index]!)) {
        token += ` ${words[index++]}`;
      }
    }
    const trailing = /[.!؟،,:;]+$/.exec(token)?.[0] ?? "";
    if (trailing && trailing.length < token.length) {
      tokens.push(token.slice(0, -trailing.length), trailing);
    } else {
      tokens.push(token);
    }
  }
  return tokens;
}

export function getStoreOgFontFamily(text: string) {
  return hasArabicScript(text)
    ? `${storeOgFonts.arabic.family}, ${storeOgFonts.sans.family}`
    : storeOgFonts.sans.family;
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
      background: storeOgColors.background,
      foreground: storeOgColors.foreground,
      mutedForeground: storeOgColors.mutedForeground,
      tileBackground: storeOgColors.action,
      tileForeground: storeOgColors.actionForeground,
    };
  }

  const usesDarkInk = contrast.tone === "dark";
  return {
    background: contrast.hex,
    foreground: usesDarkInk ? "#0a0a0a" : "#ffffff",
    mutedForeground: usesDarkInk
      ? "rgba(10, 10, 10, 0.72)"
      : "rgba(255, 255, 255, 0.8)",
    tileBackground: usesDarkInk ? "#0a0a0a" : "#ffffff",
    tileForeground: contrast.hex,
  };
}

export function getStoreInitial(store: { name: string; slug: string }) {
  return getStoreBrandInitial(store);
}

function getUploadthingAppId() {
  const token = env.UPLOADTHING_TOKEN;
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
