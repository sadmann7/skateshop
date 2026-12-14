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

// Zero-width joiners spell words in Persian, Sinhala and other scripts.
const handleWord = String.raw`(?:[\p{Ll}\p{Lm}\p{Lo}][\p{M}‌‍]*|\p{N})+`;
const handlePattern = new RegExp(`^${handleWord}(?:-${handleWord})*$`, "u");
const danglingJoinerPattern = /[‌‍](?![\p{L}\p{M}])/u;

export const handleFormatError =
  "Use lowercase letters and numbers in any language, joined by single hyphens.";

export function isHandle(value: string) {
  return (
    handlePattern.test(value) &&
    !danglingJoinerPattern.test(value) &&
    value === value.normalize("NFC")
  );
}

// Compatibility forms fold only in Latin and common characters, since folding Thai or Lao respells words.
function foldCompatibilityForms(text: string, form: "NFKC" | "NFKD") {
  return text.replace(/[\p{Script=Latin}\p{Script=Common}]+/gu, (run) =>
    run.normalize(form),
  );
}

export function normalizeHandle(value: string, locale: string) {
  return foldCompatibilityForms(value, "NFKC")
    .toLocaleLowerCase(locale)
    .normalize("NFC");
}

export function toHandle(name: string, locale: string) {
  const text = foldCompatibilityForms(name.toLocaleLowerCase(locale), "NFKD")
    .replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
    .toLowerCase()
    .normalize("NFC")
    .replace(/[\p{Lu}\p{Lt}]+/gu, " ")
    .replace(/(?<![\p{L}\p{M}‌‍])[\p{M}‌‍]+/gu, "")
    .replace(/[‌‍]+(?![\p{L}\p{M}])/gu, "")
    .replace(/[^\p{L}\p{M}\p{N}‌‍]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return Array.from(text).slice(0, 63).join("").replace(/[-‌‍]+$/, "");
}
