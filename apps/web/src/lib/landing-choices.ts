import { storeAccentPresets } from "./store-branding.ts";

export interface LandingChoices {
  name: string;
  accent: string;
  goodsId: string;
}

export const landingChoicesKey = "landing-choices";
export const maxLandingNameLength = 60;
export const defaultLandingAccent = "#18181B";

export function parseLandingChoices(
  text: string | null,
  goodsIds: readonly string[],
): Partial<LandingChoices> {
  if (!text) return {};
  let saved: unknown;
  try {
    saved = JSON.parse(text);
  } catch {
    return {};
  }
  if (typeof saved !== "object" || saved === null) return {};

  const choices: Partial<LandingChoices> = {};
  if ("name" in saved && typeof saved.name === "string") {
    choices.name = saved.name.slice(0, maxLandingNameLength);
  }
  if ("accent" in saved) {
    const preset = storeAccentPresets.find(({ hex }) => hex === saved.accent);
    if (preset) choices.accent = preset.hex;
  }
  if ("goodsId" in saved) {
    const goodsId = goodsIds.find((id) => id === saved.goodsId);
    if (goodsId) choices.goodsId = goodsId;
  }
  return choices;
}
