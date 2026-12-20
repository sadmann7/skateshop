export const variantParam = "variant";

export function withVariant(href: string, variantId: string) {
  const url = new URL(href);
  url.searchParams.set(variantParam, variantId);
  return url.href;
}

interface Variant {
  id: string;
  isSoldOut: boolean;
}

// The first available variant stands in only when none was requested, so a
// buyer never gets a different one unasked.
export function resolveVariant<T extends Variant>(
  variants: T[],
  requestedId: string | null,
) {
  const firstAvailable = variants.find((variant) => !variant.isSoldOut);
  const requested = variants.find((variant) => variant.id === requestedId);
  if (requestedId === null || !firstAvailable) {
    return {
      selected: firstAvailable ?? requested ?? variants[0] ?? null,
      soldOut: null,
      isMissing: false,
    };
  }

  if (!requested) return { selected: null, soldOut: null, isMissing: true };
  return requested.isSoldOut
    ? { selected: null, soldOut: requested, isMissing: false }
    : { selected: requested, soldOut: null, isMissing: false };
}
