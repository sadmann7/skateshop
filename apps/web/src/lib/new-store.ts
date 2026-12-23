import { reservedStoreSlugs } from "@skateshop/db/reserved-store-slugs";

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

export interface StoreSettingsFormInput {
  name: string;
  description: string | null;
  locales: Locale[];
  defaultLocale: Locale;
  country?: string;
  currency?: string;
}

export type StoreSettingsErrors = Partial<
  Record<
    "name" | "description" | "country" | "locales" | "defaultLocale",
    string
  >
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

export const maxStoreNameLength = 80;

function getText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function parseStoreName(formData: FormData) {
  const name = getText(formData, "name");
  if (!name) return { name, error: "Name your store." };
  if (name.length > maxStoreNameLength) {
    return {
      name,
      error: `Keep the name to ${maxStoreNameLength} characters.`,
    };
  }
  return { name, error: undefined };
}

function parseStoreCountry(formData: FormData) {
  const country = storeCountries.find(
    (option) => option.code === getText(formData, "country"),
  );
  if (!country) {
    return {
      country: undefined,
      error: "Choose the country the store sells from.",
    };
  }
  return { country, error: undefined };
}

function parseStoreLocales(formData: FormData) {
  const locales = [
    ...new Set(
      formData
        .getAll("locales")
        .filter((value): value is string => typeof value === "string"),
    ),
  ].filter(isLocale);
  const localesError =
    locales.length === 0 ? "Choose at least one language." : undefined;

  const defaultLocale = getText(formData, "defaultLocale");
  const isValidDefault =
    isLocale(defaultLocale) && locales.includes(defaultLocale);
  const defaultLocaleError = isValidDefault
    ? undefined
    : "Pick a default language from the ones chosen.";

  return {
    locales,
    defaultLocale: isValidDefault ? defaultLocale : undefined,
    localesError,
    defaultLocaleError,
  };
}

export function parseNewStore(
  formData: FormData,
):
  | { store: NewStoreInput; errors?: undefined }
  | { store?: undefined; errors: NewStoreErrors } {
  const errors: NewStoreErrors = {};

  const { name, error: nameError } = parseStoreName(formData);
  if (nameError) errors.name = nameError;

  const slug = getText(formData, "slug").toLowerCase();
  const slugError = getSlugError(slug);
  if (slugError) errors.slug = slugError;

  const { country, error: countryError } = parseStoreCountry(formData);
  if (countryError) errors.country = countryError;

  const { locales, defaultLocale, localesError, defaultLocaleError } =
    parseStoreLocales(formData);
  if (localesError) errors.locales = localesError;
  if (defaultLocaleError) errors.defaultLocale = defaultLocaleError;

  if (Object.keys(errors).length > 0 || !country || !defaultLocale) {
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

export function parseStoreSettings(
  formData: FormData,
  options: { isCountryLocked: boolean },
):
  | { settings: StoreSettingsFormInput; errors?: undefined }
  | { settings?: undefined; errors: StoreSettingsErrors } {
  const errors: StoreSettingsErrors = {};

  const { name, error: nameError } = parseStoreName(formData);
  if (nameError) errors.name = nameError;

  const descriptionText = getText(formData, "description");
  if (descriptionText.length > 300) {
    errors.description = "Keep the description to 300 characters.";
  }

  let countryCode: string | undefined;
  let currencyCode: string | undefined;
  if (!options.isCountryLocked) {
    const { country, error: countryError } = parseStoreCountry(formData);
    if (countryError || !country) {
      errors.country =
        countryError ?? "Choose the country the store sells from.";
    } else {
      countryCode = country.code;
      currencyCode = country.currency;
    }
  }

  const { locales, defaultLocale, localesError, defaultLocaleError } =
    parseStoreLocales(formData);
  if (localesError) errors.locales = localesError;
  if (defaultLocaleError) errors.defaultLocale = defaultLocaleError;

  if (Object.keys(errors).length > 0 || !defaultLocale) {
    return { errors };
  }

  return {
    settings: {
      name,
      description: descriptionText || null,
      locales,
      defaultLocale,
      ...(countryCode && currencyCode
        ? { country: countryCode, currency: currencyCode }
        : {}),
    },
  };
}
