import type { CollectionInput } from "@skateshop/db/collections";

import { toSlug } from "./slug.ts";

export type CollectionFormErrors = Partial<Record<string, string>>;

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const maxCollectionDescription = 2000;

export function getCollectionSlugError(slug: string) {
  if (!slug) return "Choose a URL for the collection.";
  if (slug.length > 100) return "Keep the URL to 100 characters.";
  if (!slugPattern.test(slug)) {
    return "Use lowercase letters, numbers and single hyphens.";
  }
  return null;
}

export function collectionTranslationField(
  locale: string,
  field: "name" | "description" | "slug",
) {
  return `translations.${locale}.${field}`;
}

function getText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function parseTranslation(
  formData: FormData,
  locale: string,
  defaultSlug: string,
  errors: CollectionFormErrors,
) {
  const field = (name: Parameters<typeof collectionTranslationField>[1]) =>
    collectionTranslationField(locale, name);

  const name = getText(formData, field("name"));
  const description = getText(formData, field("description"));
  const typedSlug = getText(formData, field("slug")).toLowerCase();

  if (name.length > 120) {
    errors[field("name")] = "Keep the name to 120 characters.";
  } else if (!name && description) {
    errors[field("name")] = "Add a name, or clear this language's fields.";
  }
  if (description.length > maxCollectionDescription) {
    errors[field("description")] = "Keep the description to 2,000 characters.";
  }

  const slug = typedSlug || toSlug(name) || defaultSlug;
  if (name && typedSlug) {
    const slugError = getCollectionSlugError(typedSlug);
    if (slugError) errors[field("slug")] = slugError;
  }

  return {
    locale,
    name,
    description: description || null,
    slug: getCollectionSlugError(slug) ? defaultSlug : slug,
  };
}

export function parseCollectionForm(
  formData: FormData,
  {
    locale,
    translationLocales = [],
  }: { locale: string; translationLocales?: string[] },
):
  | { collection: CollectionInput; errors?: undefined }
  | { collection?: undefined; errors: CollectionFormErrors } {
  const errors: CollectionFormErrors = {};

  const name = getText(formData, "name");
  if (!name) errors.name = "Name the collection.";
  else if (name.length > 120) errors.name = "Keep the name to 120 characters.";

  const slug = getText(formData, "slug").toLowerCase();
  const slugError = getCollectionSlugError(slug);
  if (slugError) errors.slug = slugError;

  const description = getText(formData, "description");
  if (description.length > maxCollectionDescription) {
    errors.description = "Keep the description to 2,000 characters.";
  }

  const translations = translationLocales
    .filter(
      (translationLocale) =>
        translationLocale !== locale &&
        formData.has(collectionTranslationField(translationLocale, "name")),
    )
    .map((translationLocale) =>
      parseTranslation(formData, translationLocale, slug, errors),
    );

  if (Object.keys(errors).length > 0) return { errors };
  return {
    collection: {
      locale,
      name,
      description: description || null,
      slug,
      translations,
    },
  };
}
