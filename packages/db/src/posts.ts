import { and, asc, desc, eq, gt, lte, min, ne, sql } from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  storePosts,
  type StorePostStatus,
  storePostTranslations,
} from "./schema/index.ts";
import { normalizeImageUrl } from "./sections.ts";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export const maxPostTags = 10;
export const maxPostTagLength = 40;
export const maxPostExcerptLength = 300;
export const maxPostAuthorLength = 80;
export const maxPostCoverAltLength = 200;

export interface PostTranslationInput {
  locale: string;
  /** The post's title in this locale, or empty to remove the translation so the store falls back to the default locale. */
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  coverImageAlt: string;
}

export interface PostInput extends PostTranslationInput {
  status: StorePostStatus;
  /** When the post goes live; a future time schedules it. Required when published. */
  publishedAt: Date | null;
  coverImageUrl: string | null;
  coverImageKey: string | null;
  authorName: string | null;
  tags: string[];
  /** Translations into the store's other locales, saved with the post. */
  translations?: PostTranslationInput[];
}

export type SavePostResult =
  | { postId: string; error?: undefined }
  | {
      postId?: undefined;
      error: "not-found" | "slug-taken" | "invalid-cover" | "missing-date";
      /** The locale whose URL another post already uses, when the clash is in a translation. */
      locale?: string;
    };

/** Turns tags as typed into lowercase handles without duplicates, keeping the first ten. */
export function normalizePostTags(tags: readonly string[]) {
  const seen = new Set<string>();
  for (const tag of tags) {
    const handle = tag
      .normalize("NFKC")
      .trim()
      .toLowerCase()
      .replaceAll(/[^\p{L}\p{N}]+/gu, "-")
      .replaceAll(/^-+|-+$/g, "")
      .slice(0, maxPostTagLength)
      .replace(/-+$/, "");
    if (handle) seen.add(handle);
    if (seen.size === maxPostTags) break;
  }
  return [...seen];
}

/** Whether a post is live on the store at the given time. */
export function isPostLive(
  post: { status: StorePostStatus; publishedAt: Date | null },
  now: Date,
) {
  return (
    post.status === "published" &&
    post.publishedAt !== null &&
    post.publishedAt <= now
  );
}

function pickTranslation<T extends { locale: string }>(
  translations: T[],
  locale: string,
) {
  return translations.find((item) => item.locale === locale) ?? translations[0];
}

function savePostError(code: "not-found" | "slug-taken", locale?: string) {
  return Object.assign(new Error(code), {
    savePostCode: code,
    savePostLocale: locale,
  });
}

function isUniqueViolation(error: unknown, constraintPrefix: string) {
  for (let current = error; current instanceof Error;) {
    const { code, constraint } = current as Error & {
      code?: string;
      constraint?: string;
    };
    if (code === "23505" && constraint?.startsWith(constraintPrefix)) {
      return true;
    }
    current = current.cause;
  }
  return false;
}

/** Lists a store's posts, newest first, with their default-locale title and slug. */
export async function listOwnerPosts(
  db: Database,
  storeId: string,
  locale: string,
) {
  const rows = await db.query.storePosts.findMany({
    columns: {
      id: true,
      status: true,
      publishedAt: true,
      tags: true,
      updatedAt: true,
    },
    where: eq(storePosts.storeId, storeId),
    orderBy: [
      sql`${storePosts.publishedAt} desc nulls first`,
      desc(storePosts.createdAt),
    ],
    with: {
      translations: {
        columns: { locale: true, title: true, slug: true },
        orderBy: [asc(storePostTranslations.locale)],
      },
    },
  });

  return rows.map((row) => {
    const translation = pickTranslation(row.translations, locale);
    return {
      id: row.id,
      title: translation?.title ?? "",
      slug: translation?.slug ?? "",
      status: row.status,
      publishedAt: row.publishedAt,
      tags: row.tags,
      translatedLocales: row.translations.map((item) => item.locale),
      updatedAt: row.updatedAt,
    };
  });
}

export type OwnerPostListItem = Awaited<
  ReturnType<typeof listOwnerPosts>
>[number];

/** Loads one post of a store with its default-locale fields and other translations. */
export async function getOwnerPost(
  db: Database,
  storeId: string,
  postId: string,
  locale: string,
) {
  const post = await db.query.storePosts.findFirst({
    where: and(eq(storePosts.id, postId), eq(storePosts.storeId, storeId)),
    with: {
      translations: {
        columns: {
          locale: true,
          title: true,
          slug: true,
          excerpt: true,
          body: true,
          coverImageAlt: true,
        },
        orderBy: [asc(storePostTranslations.locale)],
      },
    },
  });
  if (!post) return undefined;

  const translation = post.translations.find((item) => item.locale === locale);
  return {
    id: post.id,
    status: post.status,
    publishedAt: post.publishedAt,
    coverImageUrl: post.coverImageUrl,
    coverImageKey: post.coverImageKey,
    authorName: post.authorName,
    tags: post.tags,
    title: translation?.title ?? "",
    slug: translation?.slug ?? "",
    excerpt: translation?.excerpt ?? "",
    body: translation?.body ?? "",
    coverImageAlt: translation?.coverImageAlt ?? "",
    translations: post.translations.filter((item) => item.locale !== locale),
    updatedAt: post.updatedAt,
  };
}

export type OwnerPost = NonNullable<Awaited<ReturnType<typeof getOwnerPost>>>;

/** Creates or updates a store post with its translations. */
export async function savePost(
  db: Database,
  storeId: string,
  postId: string | null,
  input: PostInput,
): Promise<SavePostResult> {
  const coverImageUrl = normalizeImageUrl(input.coverImageUrl);
  if (coverImageUrl === undefined) return { error: "invalid-cover" };
  if (input.status === "published" && !input.publishedAt) {
    return { error: "missing-date" };
  }

  const values = {
    status: input.status,
    publishedAt: input.publishedAt,
    coverImageUrl,
    coverImageKey: coverImageUrl ? input.coverImageKey?.trim() || null : null,
    authorName: input.authorName?.trim() || null,
    tags: normalizePostTags(input.tags),
  };

  try {
    return await db.transaction(async (tx) => {
      let savedId = postId;
      if (savedId) {
        const [updated] = await tx
          .update(storePosts)
          .set({ ...values, updatedAt: new Date() })
          .where(
            and(eq(storePosts.id, savedId), eq(storePosts.storeId, storeId)),
          )
          .returning({ id: storePosts.id });
        if (!updated) throw savePostError("not-found");
      } else {
        const [created] = await tx
          .insert(storePosts)
          .values({ storeId, ...values })
          .returning({ id: storePosts.id });
        if (!created) throw savePostError("not-found");
        savedId = created.id;
      }

      await savePostTranslation(tx, storeId, savedId, input, false);
      for (const translation of input.translations ?? []) {
        if (translation.locale === input.locale) continue;
        await savePostTranslation(tx, storeId, savedId, translation, true);
      }

      return { postId: savedId };
    });
  } catch (error) {
    if (error instanceof Error && "savePostCode" in error) {
      const { savePostCode, savePostLocale } = error as ReturnType<
        typeof savePostError
      >;
      return savePostLocale
        ? { error: savePostCode, locale: savePostLocale }
        : { error: savePostCode };
    }
    if (isUniqueViolation(error, "store_post_translations")) {
      return { error: "slug-taken" };
    }
    throw error;
  }
}

async function savePostTranslation(
  tx: Transaction,
  storeId: string,
  postId: string,
  translation: PostTranslationInput,
  isOptional: boolean,
) {
  const { locale } = translation;
  if (!translation.title && isOptional) {
    await tx
      .delete(storePostTranslations)
      .where(
        and(
          eq(storePostTranslations.postId, postId),
          eq(storePostTranslations.storeId, storeId),
          eq(storePostTranslations.locale, locale),
        ),
      );
    return;
  }

  const [clash] = await tx
    .select({ postId: storePostTranslations.postId })
    .from(storePostTranslations)
    .where(
      and(
        eq(storePostTranslations.storeId, storeId),
        eq(storePostTranslations.slug, translation.slug),
        ne(storePostTranslations.postId, postId),
      ),
    )
    .limit(1);
  if (clash) {
    throw savePostError("slug-taken", isOptional ? locale : undefined);
  }

  const values = {
    title: translation.title,
    slug: translation.slug,
    excerpt: translation.excerpt,
    body: translation.body,
    coverImageAlt: translation.coverImageAlt,
  };
  await tx
    .insert(storePostTranslations)
    .values({ postId, storeId, locale, ...values })
    .onConflictDoUpdate({
      target: [storePostTranslations.postId, storePostTranslations.locale],
      set: values,
    });
}

/** Deletes a store post along with its translations. */
export async function deletePost(
  db: Database,
  storeId: string,
  postId: string,
) {
  const [deleted] = await db
    .delete(storePosts)
    .where(and(eq(storePosts.id, postId), eq(storePosts.storeId, storeId)))
    .returning({ id: storePosts.id });
  return Boolean(deleted);
}

interface StorefrontPostStore {
  id: string;
  defaultLocale: string;
  locales: string[];
}

function pickStoreTranslation<T extends { locale: string }>(
  translations: T[],
  locale: string,
  defaultLocale: string,
) {
  return (
    translations.find((item) => item.locale === locale) ??
    translations.find((item) => item.locale === defaultLocale) ??
    translations[0]
  );
}

function getPostSlugs(
  store: StorefrontPostStore,
  translations: { locale: string; slug: string }[],
) {
  const slugs: Record<string, string> = {};
  for (const storeLocale of store.locales) {
    const localized = pickStoreTranslation(
      translations,
      storeLocale,
      store.defaultLocale,
    );
    if (localized) slugs[storeLocale] = localized.slug;
  }
  return slugs;
}

function livePostsWhere(storeId: string, now: Date) {
  return and(
    eq(storePosts.storeId, storeId),
    eq(storePosts.status, "published"),
    lte(storePosts.publishedAt, now),
  );
}

/** Lists the posts live on a store at the given time, newest first, in a locale with the default locale as fallback. */
export async function listStorefrontPosts(
  db: Database,
  store: StorefrontPostStore,
  locale: string,
  now: Date,
) {
  const rows = await db.query.storePosts.findMany({
    columns: {
      id: true,
      publishedAt: true,
      coverImageUrl: true,
      authorName: true,
      tags: true,
      updatedAt: true,
    },
    where: livePostsWhere(store.id, now),
    orderBy: [desc(storePosts.publishedAt), desc(storePosts.id)],
    with: {
      translations: {
        columns: {
          locale: true,
          title: true,
          slug: true,
          excerpt: true,
          coverImageAlt: true,
        },
        orderBy: [asc(storePostTranslations.locale)],
      },
    },
  });

  return rows.flatMap((row) => {
    const translation = pickStoreTranslation(
      row.translations,
      locale,
      store.defaultLocale,
    );
    if (!translation || !row.publishedAt) return [];
    return [
      {
        id: row.id,
        title: translation.title,
        slug: translation.slug,
        locale: translation.locale,
        excerpt: translation.excerpt,
        coverImageUrl: row.coverImageUrl,
        coverImageAlt: translation.coverImageAlt,
        authorName: row.authorName,
        tags: row.tags,
        slugs: getPostSlugs(store, row.translations),
        publishedAt: row.publishedAt,
        updatedAt: row.updatedAt,
      },
    ];
  });
}

/** Loads a post live on a store at the given time by its slug in any locale, translated with the default locale as fallback. */
export async function getStorefrontPost(
  db: Database,
  store: StorefrontPostStore,
  locale: string,
  slug: string,
  now: Date,
) {
  const matches = await db
    .select({
      postId: storePostTranslations.postId,
      locale: storePostTranslations.locale,
    })
    .from(storePostTranslations)
    .innerJoin(
      storePosts,
      and(
        eq(storePosts.id, storePostTranslations.postId),
        eq(storePosts.storeId, storePostTranslations.storeId),
      ),
    )
    .where(
      and(
        eq(storePostTranslations.storeId, store.id),
        eq(storePostTranslations.slug, slug),
        eq(storePosts.status, "published"),
        lte(storePosts.publishedAt, now),
      ),
    )
    .orderBy(asc(storePostTranslations.locale));
  const match = pickStoreTranslation(matches, locale, store.defaultLocale);
  if (!match) return undefined;

  const post = await db.query.storePosts.findFirst({
    where: and(eq(storePosts.id, match.postId), livePostsWhere(store.id, now)),
    with: {
      translations: {
        columns: {
          locale: true,
          title: true,
          slug: true,
          excerpt: true,
          body: true,
          coverImageAlt: true,
        },
        orderBy: [asc(storePostTranslations.locale)],
      },
    },
  });
  if (!post?.publishedAt) return undefined;

  const translation = pickStoreTranslation(
    post.translations,
    locale,
    store.defaultLocale,
  );
  if (!translation) return undefined;
  const fallback = pickStoreTranslation(
    post.translations,
    store.defaultLocale,
    store.defaultLocale,
  );
  const hasBody = translation.body.trim().length > 0;

  return {
    id: post.id,
    title: translation.title,
    slug: translation.slug,
    locale: translation.locale,
    excerpt: translation.excerpt || fallback?.excerpt || "",
    body: hasBody ? translation.body : (fallback?.body ?? ""),
    bodyLocale: !hasBody && fallback ? fallback.locale : translation.locale,
    coverImageUrl: post.coverImageUrl,
    coverImageAlt: translation.coverImageAlt || fallback?.coverImageAlt || "",
    authorName: post.authorName,
    tags: post.tags,
    slugs: getPostSlugs(store, post.translations),
    publishedAt: post.publishedAt,
    updatedAt: post.updatedAt,
  };
}

/** Finds when a store's next scheduled post goes live after the given time, optionally only the post with a slug. */
export async function getNextPostPublishAt(
  db: Database,
  storeId: string,
  now: Date,
  slug?: string,
) {
  const where = and(
    eq(storePosts.storeId, storeId),
    eq(storePosts.status, "published"),
    gt(storePosts.publishedAt, now),
  );
  const [row] =
    slug === undefined
      ? await db
          .select({ publishedAt: min(storePosts.publishedAt) })
          .from(storePosts)
          .where(where)
      : await db
          .select({ publishedAt: min(storePosts.publishedAt) })
          .from(storePosts)
          .innerJoin(
            storePostTranslations,
            and(
              eq(storePostTranslations.postId, storePosts.id),
              eq(storePostTranslations.storeId, storePosts.storeId),
            ),
          )
          .where(and(where, eq(storePostTranslations.slug, slug)));
  return row?.publishedAt ?? null;
}
