import type { PageInput } from "@skateshop/db/navigation";
import type { StorePageKind } from "@skateshop/db/schema";

import { sanitizeRichText } from "./rich-text.ts";
import { toSlug } from "./slug.ts";

export type PageFormErrors = Partial<Record<string, string>>;

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const maxPageTitle = 120;
export const maxPageBody = 50_000;
export const maxRawPageBody = maxPageBody * 2;

export const storePageKinds = [
  "terms",
  "privacy",
  "refund",
  "shipping",
] as const satisfies readonly StorePageKind[];

export const storePageKindLabels: Record<StorePageKind, string> = {
  terms: "Terms of service",
  privacy: "Privacy policy",
  refund: "Refund policy",
  shipping: "Shipping policy",
};

function isStorePageKind(value: string): value is StorePageKind {
  return (storePageKinds as readonly string[]).includes(value);
}

export function getPageSlugError(slug: string) {
  if (!slug) return "Choose a URL for the page.";
  if (slug.length > 100) return "Keep the URL to 100 characters.";
  if (!slugPattern.test(slug)) {
    return "Use lowercase letters, numbers and single hyphens.";
  }
  return null;
}

export function pageTranslationField(
  locale: string,
  field: "title" | "slug" | "body",
) {
  return `translations.${locale}.${field}`;
}

function getText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function getRawText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function parseTranslation(
  formData: FormData,
  locale: string,
  defaultSlug: string,
  errors: PageFormErrors,
) {
  const field = (name: Parameters<typeof pageTranslationField>[1]) =>
    pageTranslationField(locale, name);

  const title = getText(formData, field("title"));
  const rawBody = getRawText(formData, field("body"));
  const isBodyTooLong = rawBody.length > maxRawPageBody;
  const body = isBodyTooLong ? "" : sanitizeRichText(rawBody).trim();
  const typedSlug = getText(formData, field("slug")).toLowerCase();

  if (title.length > maxPageTitle) {
    errors[field("title")] = `Keep the title to ${maxPageTitle} characters.`;
  } else if (!title && (body || isBodyTooLong)) {
    errors[field("title")] = "Add a title, or clear this language's content.";
  }
  if (isBodyTooLong || body.length > maxPageBody) {
    errors[field("body")] = "Keep the page content under 50,000 characters.";
  }

  const slug = typedSlug || toSlug(title) || defaultSlug;
  if (title && typedSlug) {
    const slugError = getPageSlugError(typedSlug);
    if (slugError) errors[field("slug")] = slugError;
  }

  return {
    locale,
    title,
    slug: getPageSlugError(slug) ? defaultSlug : slug,
    body,
  };
}

export function parsePageForm(
  formData: FormData,
  {
    locale,
    translationLocales = [],
  }: { locale: string; translationLocales?: string[] },
):
  | { page: PageInput; errors?: undefined }
  | { page?: undefined; errors: PageFormErrors } {
  const errors: PageFormErrors = {};

  const title = getText(formData, "title");
  if (!title) errors.title = "Give the page a title.";
  else if (title.length > maxPageTitle) {
    errors.title = `Keep the title to ${maxPageTitle} characters.`;
  }

  const slug = getText(formData, "slug").toLowerCase();
  const slugError = getPageSlugError(slug);
  if (slugError) errors.slug = slugError;

  const rawBody = getRawText(formData, "body");
  const isBodyTooLong = rawBody.length > maxRawPageBody;
  const body = isBodyTooLong ? "" : sanitizeRichText(rawBody).trim();
  if (isBodyTooLong || body.length > maxPageBody) {
    errors.body = "Keep the page content under 50,000 characters.";
  }

  const rawKind = getText(formData, "kind");
  let kind: StorePageKind | null = null;
  if (isStorePageKind(rawKind)) kind = rawKind;
  else if (rawKind && rawKind !== "none") {
    errors.kind = "Choose a policy from the list.";
  }

  const isVisible = formData.get("isVisible") !== "false";
  const linkInFooterHelp = formData.get("linkInFooterHelp") === "true";

  const translations = translationLocales
    .filter(
      (translationLocale) =>
        translationLocale !== locale &&
        formData.has(pageTranslationField(translationLocale, "title")),
    )
    .map((translationLocale) =>
      parseTranslation(formData, translationLocale, slug, errors),
    );

  if (Object.keys(errors).length > 0) return { errors };
  return {
    page: {
      locale,
      title,
      slug,
      body,
      kind,
      isVisible,
      linkInFooterHelp,
      translations,
    },
  };
}
