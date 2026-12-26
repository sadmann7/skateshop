"use client";

import { defaultLandingAccent, landingChoicesKey } from "@/lib/landing-choices";
import { getStoreThemeStyle, storeAccentPresets } from "@/lib/store-branding";

import { BeforePaintScript } from "./before-paint-script";

export const darkAccentStyles: Record<string, Record<string, string>> = {
  [defaultLandingAccent]: {
    "--landing-action": "var(--primary)",
    "--landing-action-foreground": "var(--primary-foreground)",
  },
  "#FDC700": getStoreThemeStyle("#F0B100"),
  "#1447E6": {
    ...getStoreThemeStyle("#193CB8"),
    "--store-accent-foreground": "#EFF6FF",
  },
  "#008236": {
    ...getStoreThemeStyle("#016630"),
    "--store-accent-foreground": "#F0FDF4",
  },
  "#C10007": {
    ...getStoreThemeStyle("#9F0712"),
    "--store-accent-foreground": "#FEF2F2",
  },
};

function getDeclarations(style: Record<string, string>) {
  return Object.entries(style)
    .map(([name, value]) => `${name}:${value};`)
    .join("");
}

function getAccentCss(accent: string) {
  const light = getDeclarations({
    ...getStoreThemeStyle(accent),
    ...(accent === defaultLandingAccent && {
      "--landing-action-hover":
        "color-mix(in oklch, var(--landing-action, var(--store-accent)) 80%, var(--muted-foreground))",
    }),
  });
  const dark = getDeclarations(darkAccentStyles[accent] ?? {});
  return `:root{${light}}.dark{${dark}}`;
}

const accentCss = Object.fromEntries(
  storeAccentPresets.map(({ hex }) => [hex, getAccentCss(hex)]),
);

function applySavedAccent(key: string, css: typeof accentCss) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
    const savedCss = css[saved?.accent];
    const style = document.currentScript?.previousElementSibling;
    if (style && savedCss) style.textContent = savedCss;
  } catch {}
}

const savedAccentScript = `(${applySavedAccent.toString()})(${JSON.stringify(landingChoicesKey)}, ${JSON.stringify(accentCss)})`;

export function LandingAccent({ accent }: { accent: string }) {
  return (
    <>
      <style suppressHydrationWarning>{getAccentCss(accent)}</style>
      <BeforePaintScript code={savedAccentScript} />
    </>
  );
}
