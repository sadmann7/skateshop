"use client";

import * as React from "react";

import { landingChoicesKey } from "@/lib/landing-choices";
import { getStoreThemeStyle, storeAccentPresets } from "@/lib/store-branding";

function getAccentCss(accent: string) {
  const variables = Object.entries(getStoreThemeStyle(accent))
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

function subscribe() {
  return () => {};
}

// Next.js keeps the page in the document, hidden, after a visitor leaves it.
function enableWhileVisible(style: HTMLStyleElement) {
  style.media = "";
  return () => {
    style.media = "not all";
  };
}

export function LandingAccent({ accent }: { accent: string }) {
  // The script paints the saved color before React loads. React never runs a
  // script it creates on the client, so it only goes in server HTML.
  const isServerHtml = React.useSyncExternalStore(
    subscribe,
    () => false,
    () => true,
  );
  return (
    <>
      <style ref={enableWhileVisible} suppressHydrationWarning>
        {getAccentCss(accent)}
      </style>
      {isServerHtml ? (
        <script dangerouslySetInnerHTML={{ __html: savedAccentScript }} />
      ) : null}
    </>
  );
}
