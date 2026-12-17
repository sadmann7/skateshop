import type { ProductInput } from "@skateshop/db/catalog";

import { maxInventory, maxPrice, maxSkuLength } from "./catalog-limits.ts";
import { locales } from "./locales.ts";
import { isProductId } from "./product-id.ts";
import {
  handleFormatError,
  isHandle,
  normalizeHandle,
  toHandle,
} from "./slug.ts";

export type ProductFormErrors = Partial<Record<string, string>>;

const reservedProductSlugs = new Set<string>([
  "account",
  "blog",
  "checkout",
  "cart",
  "collections",
  "gift-cards",
  "pages",
  "search",
  ...locales,
]);
const productStatuses = new Set(["draft", "active", "archived"]);
export const maxVariants = 100;
export const maxOptions = 3;
export const maxOptionTextLength = 40;
export const searchTitleLength = { recommended: 60, max: 120 };
export const searchDescriptionLength = { recommended: 160, max: 320 };

export function getCurrencyDigits(currency: string) {
  return (
    new Intl.NumberFormat("en", {
      style: "currency",
      currency: currency.toUpperCase(),
    }).resolvedOptions().maximumFractionDigits ?? 2
  );
}

export function parseGroupedInteger(value: string, separator: "," | ".") {
  const text = value.replaceAll(/[\u00a0\u202f]/g, " ");
  if (/^\d+$/.test(text)) return Number(text);
  const groups = text.split(text.includes(" ") ? " " : separator);
  const first = groups.shift() ?? "";
  if (
    !/^\d{1,3}$/.test(first) ||
    !groups.every((part) => /^\d{3}$/.test(part))
  ) {
    return null;
  }
  return Number(first + groups.join(""));
}

/** Turns a price typed in the currency's main unit, such as 12.50 or 12,50, into its minor unit. */
export function parsePrice(value: string, currency: string) {
  const digits = getCurrencyDigits(currency);
  const text = value.trim();
  const comma = text.lastIndexOf(",");
  const dot = text.lastIndexOf(".");
  const decimalComma = comma > dot && text.length - comma - 1 <= digits;
  const decimal = decimalComma ? comma : dot;
  const whole = parseGroupedInteger(
    decimal < 0 ? text : text.slice(0, decimal),
    decimalComma ? "." : ",",
  );
  if (whole === null) return null;
  const fraction = decimal < 0 ? "" : text.slice(decimal + 1);
  if (decimal >= 0 && (!/^\d+$/.test(fraction) || fraction.length > digits)) {
    return null;
  }
  const amount =
    whole * 10 ** digits + Number(fraction.padEnd(digits, "0") || 0);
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
  if (!isHandle(slug)) return handleFormatError;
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

export function translationField(
  locale: string,
  field:
    | "name"
    | "description"
    | "slug"
    | "seoTitle"
    | "seoDescription"
    | "variantName"
    | "optionName"
    | "optionValue",
) {
  return `translations.${locale}.${field}`;
}

function parseSearchFields(
  formData: FormData,
  names: { seoTitle: string; seoDescription: string },
  errors: ProductFormErrors,
) {
  const seoTitle = getText(formData, names.seoTitle);
  const seoDescription = getText(formData, names.seoDescription);
  if (seoTitle.length > searchTitleLength.max) {
    errors[names.seoTitle] =
      `Keep the search title to ${searchTitleLength.max} characters.`;
  }
  if (seoDescription.length > searchDescriptionLength.max) {
    errors[names.seoDescription] =
      `Keep the search description to ${searchDescriptionLength.max} characters.`;
  }
  return { seoTitle: seoTitle || null, seoDescription: seoDescription || null };
}

function parseOptionText(
  value: string,
  key: string,
  errors: ProductFormErrors,
) {
  if (value.length > maxOptionTextLength) {
    errors[key] = `Keep it to ${maxOptionTextLength} characters.`;
  }
  return value || null;
}

function parseOptions(formData: FormData, errors: ProductFormErrors) {
  const ids = getTexts(formData, "optionId");
  const names = getTexts(formData, "optionName");
  if (names.length > maxOptions) {
    errors.options = `Keep it to ${maxOptions} options.`;
  }

  const seenNames = new Set<string>();
  return names.map((name, index) => {
    const key = `options.${index}`;
    if (!name) errors[`${key}.name`] = "Name the option, such as Size.";
    else if (name.length > maxOptionTextLength) {
      errors[`${key}.name`] =
        `Keep the name to ${maxOptionTextLength} characters.`;
    } else if (seenNames.has(name.toLowerCase())) {
      errors[`${key}.name`] = "Another option already has this name.";
    }
    seenNames.add(name.toLowerCase());

    const id = ids[index] ?? "";
    if (id && !isProductId(id)) errors.form = "Reload the page and try again.";
    const valueIds = getTexts(formData, `optionValueId.${index}`);
    const values = getTexts(formData, `optionValue.${index}`);
    if (values.length === 0)
      errors[`${key}.values`] = "Add at least one value.";

    const seenValues = new Set<string>();
    return {
      id: id || undefined,
      name,
      values: values.map((value, valueIndex) => {
        const valueKey = `${key}.values.${valueIndex}`;
        if (!value) errors[valueKey] = "Enter a value, or remove it.";
        else if (value.length > maxOptionTextLength) {
          errors[valueKey] =
            `Keep the value to ${maxOptionTextLength} characters.`;
        } else if (seenValues.has(value.toLowerCase())) {
          errors[valueKey] = "This option already has this value.";
        }
        seenValues.add(value.toLowerCase());
        const valueId = valueIds[valueIndex] ?? "";
        if (valueId && !isProductId(valueId)) {
          errors.form = "Reload the page and try again.";
        }
        return { id: valueId || undefined, value };
      }),
    };
  });
}

function parseTranslation(
  formData: FormData,
  locale: string,
  defaultSlug: string,
  options: NonNullable<ProductInput["options"]>,
  errors: ProductFormErrors,
): NonNullable<ProductInput["translations"]>[number] {
  const field = (name: Parameters<typeof translationField>[1]) =>
    translationField(locale, name);

  const name = getText(formData, field("name"));
  const description = getText(formData, field("description"));
  const typedSlug = normalizeHandle(getText(formData, field("slug")), locale);
  const search = parseSearchFields(
    formData,
    { seoTitle: field("seoTitle"), seoDescription: field("seoDescription") },
    errors,
  );

  if (name.length > 120) {
    errors[field("name")] = "Keep the name to 120 characters.";
  } else if (
    !name &&
    (description || search.seoTitle || search.seoDescription)
  ) {
    errors[field("name")] = "Add a name, or clear this language's fields.";
  }
  if (description.length > 5000) {
    errors[field("description")] = "Keep the description to 5,000 characters.";
  }

  const slug = typedSlug || toHandle(name, locale) || defaultSlug;
  if (name && typedSlug) {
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

  const optionNames = options.map((_, index) =>
    parseOptionText(
      getTexts(formData, field("optionName"))[index] ?? "",
      `${field("optionName")}.${index}`,
      errors,
    ),
  );
  const optionValues = options.map((option, index) => {
    const values = getTexts(formData, `${field("optionValue")}.${index}`);
    return option.values.map((_, valueIndex) =>
      parseOptionText(
        values[valueIndex] ?? "",
        `${field("optionValue")}.${index}.${valueIndex}`,
        errors,
      ),
    );
  });

  return {
    locale,
    name,
    description: description || null,
    slug: getProductSlugError(slug) ? defaultSlug : slug,
    ...search,
    variantNames,
    optionNames,
    optionValues,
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

  const slug = normalizeHandle(getText(formData, "slug"), locale);
  const slugError = getProductSlugError(slug);
  if (slugError) errors.slug = slugError;

  const description = getText(formData, "description");
  if (description.length > 5000) {
    errors.description = "Keep the description to 5,000 characters.";
  }

  const search = parseSearchFields(
    formData,
    { seoTitle: "seoTitle", seoDescription: "seoDescription" },
    errors,
  );

  const status = getText(formData, "status");
  if (!productStatuses.has(status)) errors.status = "Choose a status.";

  const options = parseOptions(formData, errors);
  const ids = getTexts(formData, "variantId");
  const names = getTexts(formData, "variantName");
  const valueIndexes = getTexts(formData, "variantValues");
  const skus = getTexts(formData, "variantSku");
  const prices = getTexts(formData, "variantPrice");
  const inventories = getTexts(formData, "variantInventory");
  const loadedInventories = getTexts(formData, "variantLoadedInventory");

  const variants: ProductInput["variants"] = [];
  const seenSkus = new Set<string>();
  const seenCombinations = new Set<string>();
  for (const index of ids.keys()) {
    const key = `variants.${index}`;
    const variantName = names[index] ?? "";
    let optionValues: number[] | undefined;
    if (options.length > 0) {
      optionValues = (valueIndexes[index] ?? "").split(",").map(Number);
      const combination = optionValues.join(",");
      if (
        optionValues.length !== options.length ||
        optionValues.some((value, optionIndex) => {
          const values = options[optionIndex]?.values ?? [];
          return !Number.isInteger(value) || !values[value];
        }) ||
        seenCombinations.has(combination)
      ) {
        errors.variants = "The variants are out of date. Reload the page.";
      }
      seenCombinations.add(combination);
    } else if (!variantName) {
      errors[`${key}.name`] = "Name the variant.";
    } else if (variantName.length > 80) {
      errors[`${key}.name`] = "Keep the name to 80 characters.";
    }

    const sku = skus[index] ?? "";
    if (sku.length > maxSkuLength)
      errors[`${key}.sku`] = `Keep the SKU to ${maxSkuLength} characters.`;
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
      ...(optionValues ? { optionValues } : {}),
    });
  }
  if (variants.length === 0) errors.variants = "Add at least one variant.";
  else if (variants.length > maxVariants) {
    errors.variants = `Keep it to ${maxVariants} variants.`;
  }

  const translations = translationLocales
    .filter(
      (translationLocale) =>
        translationLocale !== locale &&
        formData.has(translationField(translationLocale, "name")),
    )
    .map((translationLocale) =>
      parseTranslation(formData, translationLocale, slug, options, errors),
    );

  if (Object.keys(errors).length > 0) return { errors };
  return {
    product: {
      status: status as ProductInput["status"],
      locale,
      name,
      description: description || null,
      slug,
      ...search,
      variants,
      options,
      translations,
    },
  };
}
