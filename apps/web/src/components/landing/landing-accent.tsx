"use client";

import { landingChoicesKey } from "@/lib/landing-choices";
import {
  getFadedAccentInk,
  getStoreThemeStyle,
  storeAccentPresets,
} from "@/lib/store-branding";

import { BeforePaintScript } from "./before-paint-script";

const placeholderInkPercent = 60;

function getAccentCss(accent: string) {
  const variables = Object.entries({
    ...getStoreThemeStyle(accent),
    "--landing-placeholder": getFadedAccentInk(accent, placeholderInkPercent),
  })
    .map(([name, value]) => `${name}:${value};`)
    .join("");
  return `:root{${variables}background-color:var(--store-accent);}`;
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

// Next.js keeps the page in the document, hidden, after a visitor leaves it.
function enableWhileVisible(style: HTMLStyleElement) {
  style.media = "";
  return () => {
    style.media = "not all";
  };
}

export function LandingAccent({ accent }: { accent: string }) {
  return (
    <>
      <style ref={enableWhileVisible} suppressHydrationWarning>
        {getAccentCss(accent)}
      </style>
      <BeforePaintScript code={savedAccentScript} />
    </>
  );
}
