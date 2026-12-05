import { reservedStoreSlugs } from "@skateshop/db/schema";

import { isLocale, type Locale } from "./locales.ts";

export const storeCountries = [
  { code: "au", currency: "aud" },
  { code: "ca", currency: "cad" },
  { code: "de", currency: "eur" },
  { code: "es", currency: "eur" },
  { code: "fr", currency: "eur" },
  { code: "gb", currency: "gbp" },
  { code: "ie", currency: "eur" },
  { code: "it", currency: "eur" },
  { code: "nl", currency: "eur" },
  { code: "nz", currency: "nzd" },
  { code: "sg", currency: "sgd" },
  { code: "ae", currency: "aed" },
  { code: "us", currency: "usd" },
];

export interface NewStoreInput {
  name: string;
  slug: string;
  country: string;
  currency: string;
  locales: Locale[];
  defaultLocale: Locale;
}

export type NewStoreErrors = Partial<
  Record<"name" | "slug" | "country" | "locales" | "defaultLocale", string>
>;

const slugPattern = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
const reservedSlugs = new Set(reservedStoreSlugs);

export function getSlugError(slug: string) {
  if (!slug) return "Choose a subdomain.";
  if (!slugPattern.test(slug) || slug.includes("--")) {
    return "Use 3 to 63 lowercase letters, numbers and single hyphens, starting and ending with a letter or number.";
  }
  if (reservedSlugs.has(slug)) return "That subdomain is reserved.";
  return null;
}

function getText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export function parseNewStore(
  formData: FormData,
):
  | { store: NewStoreInput; errors?: undefined }
  | { store?: undefined; errors: NewStoreErrors } {
  const errors: NewStoreErrors = {};

  const name = getText(formData, "name");
  if (!name) errors.name = "Name your store.";
  else if (name.length > 80) errors.name = "Keep the name to 80 characters.";

  const slug = getText(formData, "slug").toLowerCase();
  const slugError = getSlugError(slug);
  if (slugError) errors.slug = slugError;

  const country = storeCountries.find(
    (option) => option.code === getText(formData, "country"),
  );
  if (!country) errors.country = "Choose the country the store sells from.";

  const locales = [
    ...new Set(
      formData
        .getAll("locales")
        .filter((value): value is string => typeof value === "string"),
    ),
  ].filter(isLocale);
  if (locales.length === 0) errors.locales = "Choose at least one language.";

  const defaultLocale = getText(formData, "defaultLocale");
  if (!isLocale(defaultLocale) || !locales.includes(defaultLocale)) {
    errors.defaultLocale = "Pick a default language from the ones chosen.";
  }

  if (
    Object.keys(errors).length > 0 ||
    !country ||
    !isLocale(defaultLocale)
  ) {
    return { errors };
  }
  return {
    store: {
      name,
      slug,
      country: country.code,
      currency: country.currency,
      locales,
      defaultLocale,
    },
  };
}
