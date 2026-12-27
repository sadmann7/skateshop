"use client";

import { landingChoicesKey } from "@/lib/landing-choices";
import { getStoreAccentCss, storeAccentPresets } from "@/lib/store-branding";

import { BeforePaintScript } from "./before-paint-script";

const accentCss = Object.fromEntries(
  storeAccentPresets.map(({ hex }) => [hex, getStoreAccentCss(hex)]),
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
      <style suppressHydrationWarning>{getStoreAccentCss(accent)}</style>
      <BeforePaintScript code={savedAccentScript} />
    </>
  );
}
