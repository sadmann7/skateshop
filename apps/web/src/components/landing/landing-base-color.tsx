"use client";

import { landingChoicesKey } from "@/lib/landing-choices";
import { getBaseColorTones } from "@/lib/store-branding";
import { type StoreBaseColor, storeBaseColors } from "@/lib/store-styles";

import { BeforePaintScript } from "./before-paint-script";

function getBaseColorCss(baseColor: StoreBaseColor) {
  const tones = Object.entries(getBaseColorTones(baseColor))
    .map(([name, value]) => `${name}:${value};`)
    .join("");
  return `:root{${tones}}`;
}

const baseColorCss = Object.fromEntries(
  storeBaseColors.map((baseColor) => [baseColor, getBaseColorCss(baseColor)]),
);

function applySavedBaseColor(key: string, css: typeof baseColorCss) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
    const savedCss = css[saved?.baseColor];
    const style = document.currentScript?.previousElementSibling;
    if (style && savedCss) style.textContent = savedCss;
  } catch {}
}

const savedBaseColorScript = `(${applySavedBaseColor.toString()})(${JSON.stringify(landingChoicesKey)}, ${JSON.stringify(baseColorCss)})`;

export function LandingBaseColor({ baseColor }: { baseColor: StoreBaseColor }) {
  return (
    <>
      <style suppressHydrationWarning>{getBaseColorCss(baseColor)}</style>
      <BeforePaintScript code={savedBaseColorScript} />
    </>
  );
}
