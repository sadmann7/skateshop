"use client";

import * as React from "react";

import { landingChoicesKey } from "@/lib/landing-choices";
import { getStoreThemeStyle, storeAccentPresets } from "@/lib/store-branding";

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

function subscribe() {
  return () => {};
}

export function SavedAccentScript() {
  // The script paints the saved color before React loads. React never runs a
  // script it creates on the client, so it only goes in server HTML.
  const isServerHtml = React.useSyncExternalStore(
    subscribe,
    () => false,
    () => true,
  );
  if (!isServerHtml) return null;
  return <script dangerouslySetInnerHTML={{ __html: savedAccentScript }} />;
}
