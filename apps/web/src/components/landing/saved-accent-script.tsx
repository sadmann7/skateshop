"use client";

import { landingChoicesKey } from "@/lib/landing-choices";
import { getStoreThemeStyle, storeAccentPresets } from "@/lib/store-branding";

import { BeforePaintScript } from "./before-paint-script";

const themeStyles = Object.fromEntries(
  storeAccentPresets.map(({ hex }) => [hex, getStoreThemeStyle(hex)]),
);

function applySavedAccent(key: string, styles: typeof themeStyles) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
    const root = document.currentScript?.parentElement;
    for (const [name, value] of Object.entries(styles[saved?.accent] ?? {})) {
      root?.style.setProperty(name, value);
    }
  } catch {}
}

const savedAccentScript = `(${applySavedAccent.toString()})(${JSON.stringify(landingChoicesKey)}, ${JSON.stringify(themeStyles)})`;

export function SavedAccentScript() {
  return <BeforePaintScript code={savedAccentScript} />;
}
