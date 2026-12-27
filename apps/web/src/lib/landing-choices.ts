import { isStoreBaseColor, type StoreBaseColor } from "./store-branding.ts";

export interface LandingChoices {
  name: string;
  baseColor: StoreBaseColor;
  goodsId: string;
}

export const landingChoicesKey = "landing-choices";
export const maxLandingNameLength = 60;
export const defaultLandingBaseColor: StoreBaseColor = "neutral";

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
  if ("baseColor" in saved && isStoreBaseColor(saved.baseColor)) {
    choices.baseColor = saved.baseColor;
  }
  if ("goodsId" in saved) {
    const goodsId = goodsIds.find((id) => id === saved.goodsId);
    if (goodsId) choices.goodsId = goodsId;
  }
  return choices;
}
