import type { PostInput, PostTranslationInput } from "@skateshop/db/posts";

import {
  maxPostAuthorLength,
  maxPostCoverAltLength,
  maxPostExcerptLength,
} from "@skateshop/db/posts";

import {
  getPageSlugError,
  maxPageTitle,
  type PageBodyOptions,
  parsePageBody,
} from "./page-form.ts";
import { normalizeHandle, toHandle } from "./slug.ts";

export type PostFormErrors = Partial<Record<string, string>>;

export type PostTranslationField =
  | "title"
  | "slug"
  | "excerpt"
  | "body"
  | "coverImageAlt";

export interface ParsedPost extends PostInput {
  coverImageProof: string;
}

export function postTranslationField(
  locale: string,
  field: PostTranslationField,
) {
  return `translations.${locale}.${field}`;
}

/** Splits the tags field on commas, keeping each tag as typed. */
export function splitPostTags(value: string) {
  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function getText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function getRawText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function checkLength(
  errors: PostFormErrors,
  field: string,
  value: string,
  max: number,
  label: string,
) {
  if (value.length > max) {
    errors[field] = `Keep the ${label} to ${max} characters.`;
  }
}

function parseText(
  formData: FormData,
  field: (name: PostTranslationField) => string,
  errors: PostFormErrors,
  bodyOptions: PageBodyOptions,
) {
  const title = getText(formData, field("title"));
  const excerpt = getText(formData, field("excerpt"));
  const coverImageAlt = getText(formData, field("coverImageAlt"));
  const { body, isTooLong } = parsePageBody(
    getRawText(formData, field("body")),
    bodyOptions,
  );
  checkLength(errors, field("title"), title, maxPageTitle, "title");
  checkLength(
    errors,
    field("excerpt"),
    excerpt,
    maxPostExcerptLength,
    "excerpt",
  );
  checkLength(
    errors,
    field("coverImageAlt"),
    coverImageAlt,
    maxPostCoverAltLength,
    "description",
  );
  if (isTooLong) {
    errors[field("body")] = "Keep the post under 50,000 characters.";
  }
  return { title, excerpt, coverImageAlt, body, isBodyTooLong: isTooLong };
}

function parsePublishedAt(value: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export function parsePostForm(
  formData: FormData,
  {
    locale,
    translationLocales = [],
    imageOrigin = null,
  }: {
    locale: string;
    translationLocales?: string[];
    imageOrigin?: string | null;
  },
):
  | { post: ParsedPost; errors?: undefined }
  | { post?: undefined; errors: PostFormErrors } {
  const errors: PostFormErrors = {};
  const bodyOptions = { imageOrigin };

  const text = parseText(formData, (name) => name, errors, bodyOptions);
  if (!text.title) errors.title = "Give the post a title.";

  const slug = normalizeHandle(getText(formData, "slug"), locale);
  const slugError = getPostSlugError(slug);
  if (slugError) errors.slug = slugError;

  const coverImageUrl = getText(formData, "coverImageUrl") || null;
  if (coverImageUrl && !text.coverImageAlt) {
    errors.coverImageAlt =
      "Describe the cover image for people who can't see it.";
  }

  const authorName = getText(formData, "authorName");
  checkLength(errors, "authorName", authorName, maxPostAuthorLength, "author");

  const rawStatus = getText(formData, "status");
  const status = rawStatus === "published" ? "published" : "draft";
  if (rawStatus && rawStatus !== "published" && rawStatus !== "draft") {
    errors.status = "Choose draft or published.";
  }
  const publishedAt = parsePublishedAt(getText(formData, "publishedAt"));
  if (publishedAt === undefined) {
    errors.publishedAt = "Enter a date and time.";
  } else if (status === "published" && !publishedAt) {
    errors.publishedAt = "Choose when the post goes live.";
  }

  const translations: PostTranslationInput[] = [];
  for (const translationLocale of translationLocales) {
    if (
      translationLocale === locale ||
      !formData.has(postTranslationField(translationLocale, "title"))
    ) {
      continue;
    }
    const field = (name: PostTranslationField) =>
      postTranslationField(translationLocale, name);
    const translated = parseText(formData, field, errors, bodyOptions);
    const hasContent =
      translated.body ||
      translated.excerpt ||
      translated.coverImageAlt ||
      translated.isBodyTooLong;
    if (!translated.title && hasContent) {
      errors[field("title")] = "Add a title, or clear this language's post.";
    }
    const typedSlug = normalizeHandle(
      getText(formData, field("slug")),
      translationLocale,
    );
    if (translated.title && typedSlug) {
      const translatedSlugError = getPostSlugError(typedSlug);
      if (translatedSlugError) errors[field("slug")] = translatedSlugError;
    }
    const translatedSlug =
      typedSlug || toHandle(translated.title, translationLocale) || slug;
    translations.push({
      locale: translationLocale,
      title: translated.title,
      slug: getPageSlugError(translatedSlug) ? slug : translatedSlug,
      excerpt: translated.excerpt,
      body: translated.body,
      coverImageAlt: translated.coverImageAlt,
    });
  }

  if (Object.keys(errors).length > 0) return { errors };
  return {
    post: {
      locale,
      title: text.title,
      slug,
      excerpt: text.excerpt,
      body: text.body,
      coverImageAlt: coverImageUrl ? text.coverImageAlt : "",
      status,
      publishedAt: publishedAt ?? null,
      coverImageUrl,
      coverImageKey: getText(formData, "coverImageKey") || null,
      coverImageProof: getText(formData, "coverImageProof"),
      authorName: authorName || null,
      tags: splitPostTags(getRawText(formData, "tags")),
      translations,
    },
  };
}

export type PostState = "draft" | "scheduled" | "published";

export const postStateLabels: Record<PostState, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  published: "Published",
};

export function getPostState(
  post: Pick<PostInput, "status" | "publishedAt">,
  now: Date,
): PostState {
  if (post.status === "draft" || !post.publishedAt) return "draft";
  return post.publishedAt > now ? "scheduled" : "published";
}

export function getPostSlugError(slug: string) {
  return getPageSlugError(slug)?.replace("the page", "the post") ?? null;
}
