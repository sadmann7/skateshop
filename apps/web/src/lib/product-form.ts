import type { ProductInput } from "@skateshop/db/catalog";

import { locales } from "./locales.ts";
import { isProductId } from "./product-id.ts";
import { toSlug } from "./slug.ts";

export type ProductFormErrors = Partial<Record<string, string>>;

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const reservedProductSlugs = new Set<string>(["checkout", "cart", ...locales]);
const productStatuses = new Set(["draft", "active", "archived"]);
const maxPrice = 100_000_000;
const maxInventory = 1_000_000;

export function getCurrencyDigits(currency: string) {
  return (
    new Intl.NumberFormat("en", {
      style: "currency",
      currency: currency.toUpperCase(),
    }).resolvedOptions().maximumFractionDigits ?? 2
  );
}

/** Turns a price typed in the currency's main unit, such as 12.50 or 12,50, into its minor unit. */
export function parsePrice(value: string, currency: string) {
  const digits = getCurrencyDigits(currency);
  const text = value.replaceAll(/\s/g, "");
  const lastComma = text.lastIndexOf(",");
  const isDecimalComma =
    digits > 0 &&
    lastComma > text.lastIndexOf(".") &&
    new RegExp(`^\\d{1,${digits}}$`).test(text.slice(lastComma + 1));
  const normalized = isDecimalComma
    ? `${text.slice(0, lastComma).replaceAll(".", "")}.${text.slice(lastComma + 1)}`
    : text.replaceAll(",", "");
  const pattern =
    digits > 0 ? new RegExp(`^(\\d+)(?:\\.(\\d{1,${digits}}))?$`) : /^(\d+)$/;
  const match = pattern.exec(normalized);
  if (!match) return null;
  const [, whole = "0", fraction = ""] = match;
  const amount =
    Number(whole) * 10 ** digits + Number(fraction.padEnd(digits, "0") || 0);
  return Number.isSafeInteger(amount) && amount <= maxPrice ? amount : null;
}

/** Shows a minor-unit amount in the currency's main unit for a price field, such as 12.50. */
export function formatPriceInput(amount: number, currency: string) {
  const digits = getCurrencyDigits(currency);
  return (amount / 10 ** digits).toFixed(digits);
}

export function getProductSlugError(slug: string) {
  if (!slug) return "Choose a URL for the product.";
  if (slug.length > 100) return "Keep the URL to 100 characters.";
  if (!slugPattern.test(slug)) {
    return "Use lowercase letters, numbers and single hyphens.";
  }
  if (reservedProductSlugs.has(slug)) return "That URL is reserved.";
  return null;
}

function getText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function getTexts(formData: FormData, name: string) {
  return formData
    .getAll(name)
    .map((value) => (typeof value === "string" ? value.trim() : ""));
}

/** Names the form field that holds a product's text in one of the store's other locales. */
export function translationField(
  locale: string,
  field: "name" | "description" | "slug" | "variantName",
) {
  return `translations.${locale}.${field}`;
}

function parseTranslation(
  formData: FormData,
  locale: string,
  defaultSlug: string,
  errors: ProductFormErrors,
): NonNullable<ProductInput["translations"]>[number] {
  const field = (name: Parameters<typeof translationField>[1]) =>
    translationField(locale, name);

  const name = getText(formData, field("name"));
  const description = getText(formData, field("description"));
  const typedSlug = getText(formData, field("slug")).toLowerCase();

  if (name.length > 120) {
    errors[field("name")] = "Keep the name to 120 characters.";
  } else if (!name && (description || typedSlug)) {
    errors[field("name")] = "Add a name, or clear this language's fields.";
  }
  if (description.length > 5000) {
    errors[field("description")] = "Keep the description to 5,000 characters.";
  }

  const slug = typedSlug || toSlug(name) || defaultSlug;
  if (typedSlug) {
    const slugError = getProductSlugError(typedSlug);
    if (slugError) errors[field("slug")] = slugError;
  }

  const variantNames = getTexts(formData, field("variantName")).map(
    (variantName, index) => {
      if (variantName.length > 80) {
        errors[`${field("variantName")}.${index}`] =
          "Keep the name to 80 characters.";
      }
      return variantName || null;
    },
  );

  return {
    locale,
    name,
    description: description || null,
    slug: getProductSlugError(slug) ? defaultSlug : slug,
    variantNames,
  };
}

export function parseProductForm(
  formData: FormData,
  {
    currency,
    locale,
    translationLocales = [],
  }: { currency: string; locale: string; translationLocales?: string[] },
):
  | { product: ProductInput; errors?: undefined }
  | { product?: undefined; errors: ProductFormErrors } {
  const errors: ProductFormErrors = {};

  const name = getText(formData, "name");
  if (!name) errors.name = "Name the product.";
  else if (name.length > 120) errors.name = "Keep the name to 120 characters.";

  const slug = getText(formData, "slug").toLowerCase();
  const slugError = getProductSlugError(slug);
  if (slugError) errors.slug = slugError;

  const description = getText(formData, "description");
  if (description.length > 5000) {
    errors.description = "Keep the description to 5,000 characters.";
  }

  const status = getText(formData, "status");
  if (!productStatuses.has(status)) errors.status = "Choose a status.";

  const ids = getTexts(formData, "variantId");
  const names = getTexts(formData, "variantName");
  const skus = getTexts(formData, "variantSku");
  const prices = getTexts(formData, "variantPrice");
  const inventories = getTexts(formData, "variantInventory");
  const loadedInventories = getTexts(formData, "variantLoadedInventory");

  const variants: ProductInput["variants"] = [];
  const seenSkus = new Set<string>();
  for (const [index, variantName] of names.entries()) {
    const key = `variants.${index}`;
    if (!variantName) errors[`${key}.name`] = "Name the variant.";
    else if (variantName.length > 80) {
      errors[`${key}.name`] = "Keep the name to 80 characters.";
    }

    const sku = skus[index] ?? "";
    if (sku.length > 64)
      errors[`${key}.sku`] = "Keep the SKU to 64 characters.";
    else if (sku && seenSkus.has(sku)) {
      errors[`${key}.sku`] = "Another variant already uses this SKU.";
    }
    if (sku) seenSkus.add(sku);

    const price = parsePrice(prices[index] ?? "", currency);
    if (price === null)
      errors[`${key}.price`] = "Enter a price, such as 24.99.";

    const inventoryText = inventories[index] ?? "";
    const inventory = /^\d+$/.test(inventoryText) ? Number(inventoryText) : NaN;
    if (!(inventory <= maxInventory)) {
      errors[`${key}.inventory`] = "Enter a whole number of items in stock.";
    }

    const id = ids[index] ?? "";
    if (id && !isProductId(id)) errors.form = "Reload the page and try again.";
    const loadedText = loadedInventories[index] ?? "";

    variants.push({
      id: id || undefined,
      loadedInventory:
        id && /^\d+$/.test(loadedText) ? Number(loadedText) : undefined,
      name: variantName,
      sku: sku || null,
      price: price ?? 0,
      inventory: Number.isNaN(inventory) ? 0 : inventory,
    });
  }
  if (variants.length === 0) errors.variants = "Add at least one variant.";
  else if (variants.length > 100) errors.variants = "Keep it to 100 variants.";

  const translations = translationLocales
    .filter(
      (translationLocale) =>
        translationLocale !== locale &&
        formData.has(translationField(translationLocale, "name")),
    )
    .map((translationLocale) =>
      parseTranslation(formData, translationLocale, slug, errors),
    );

  if (Object.keys(errors).length > 0) return { errors };
  return {
    product: {
      status: status as ProductInput["status"],
      locale,
      name,
      description: description || null,
      slug,
      variants,
      translations,
    },
  };
}
