import { cacheLife } from "next/cache";

export const ogSize = { width: 1200, height: 630 };

export const ogColors = {
  background: "#f2f3f0",
  foreground: "#18191c",
  mutedForeground: "#585b5f",
  coping: "#e14c2f",
};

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

interface GoogleFont {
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
} satisfies Record<string, GoogleFont>;

const fontTimeout = 3000;

async function loadGoogleFont(font: GoogleFont, text: string) {
  "use cache";
  cacheLife("max");

  const query = new URLSearchParams({
    family: `${font.family}:${font.axes}`,
    text,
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

export async function loadOgFonts(fonts: [GoogleFont, string][]) {
  const loaded = await Promise.all(
    fonts.map(([font, text]) => loadGoogleFont(font, text).catch(() => null)),
  );
  return loaded.filter((font) => font !== null);
}

const rtlPattern =
  /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;

export function canDrawText(text: string | null | undefined): text is string {
  return Boolean(text?.trim()) && !rtlPattern.test(text ?? "");
}

export function loadStoreOgFonts(text: string, monoText?: string) {
  return loadOgFonts([
    [ogFonts.wide, text],
    ...(monoText ? [[ogFonts.mono, monoText] as [GoogleFont, string]] : []),
  ]);
}

export const storeImageHeaders = {
  "cache-control":
    "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
};

export function getStoreInitial(store: { name: string; slug: string }) {
  const text = canDrawText(store.name) ? store.name.trim() : store.slug;
  return (Array.from(text)[0] ?? "").toLocaleUpperCase();
}

export function OgStoreTile({
  initial,
  size,
}: {
  initial: string;
  size: number;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        width: size,
        height: size,
        borderRadius: size / 4,
        backgroundColor: ogColors.foreground,
        color: ogColors.background,
        fontSize: size * 0.58,
        fontWeight: 800,
      }}
    >
      {initial}
    </div>
  );
}
