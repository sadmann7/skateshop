import { hasStoreAccent, normalizeHexColor } from "./store-branding.ts";

export interface OwnerStripeBranding {
  hasImage: boolean;
  hasPrimaryColor: boolean;
}

export interface ReceiptBrandingCopy {
  logo: string | null;
  primaryColor: string | null;
}

export type ReceiptBrandingStatus =
  | { status: "ready"; copy: ReceiptBrandingCopy }
  | { status: "set" | "nothingToCopy" | "shared" | "noAccount" | "unknown" };

export function isPlatformColor(
  color: string | null | undefined,
  platformColor: string | null | undefined,
) {
  if (!color) return true;
  return (
    Boolean(platformColor) &&
    normalizeHexColor(color) === normalizeHexColor(platformColor ?? "")
  );
}

export function getReceiptBrandingStatus(
  store: { logo: string | null; accentColor: string | null },
  owner: OwnerStripeBranding,
): ReceiptBrandingStatus {
  const logo =
    store.logo &&
    URL.canParse(store.logo) &&
    new URL(store.logo).protocol === "https:"
      ? store.logo
      : null;
  const accent =
    store.accentColor && hasStoreAccent(store.accentColor)
      ? normalizeHexColor(store.accentColor)
      : null;
  if (!logo && !accent) return { status: "nothingToCopy" };

  const copy = {
    logo: owner.hasImage ? null : logo,
    primaryColor: owner.hasPrimaryColor ? null : accent,
  };
  if (!copy.logo && !copy.primaryColor) return { status: "set" };
  return { status: "ready", copy };
}
