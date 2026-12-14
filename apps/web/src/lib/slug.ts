export function toSlug(name: string) {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63)
    .replace(/-+$/, "");
}

const handleWord = String.raw`(?:[\p{Ll}\p{Lm}\p{Lo}]\p{M}*|\p{N})+`;
const handlePattern = new RegExp(`^${handleWord}(?:-${handleWord})*$`, "u");

export const handleFormatError =
  "Use lowercase letters and numbers in any language, joined by single hyphens.";

export function isHandle(value: string) {
  return handlePattern.test(value);
}

export function normalizeHandle(value: string, locale: string) {
  return value.normalize("NFC").toLocaleLowerCase(locale);
}

export function toHandle(name: string, locale: string) {
  const text = name
    .toLocaleLowerCase(locale)
    .normalize("NFKD")
    .replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
    .toLowerCase()
    .normalize("NFC")
    .replace(/(?<![\p{L}\p{M}])\p{M}+/gu, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return Array.from(text).slice(0, 63).join("").replace(/-+$/, "");
}
