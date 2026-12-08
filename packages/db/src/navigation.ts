import { and, asc, eq, inArray, max, ne } from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  collections,
  collectionTranslations,
  products,
  productTranslations,
  storeLinks,
  type StoreLinkTargetKind,
  storePages,
  storePageTranslations,
} from "./schema/index.ts";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export const maxHeaderLinks = 6;
export const maxFooterColumns = 4;
export const maxFooterLinksPerColumn = 12;

export const socialPlatforms = ["instagram", "youtube", "tiktok"] as const;
export type SocialPlatform = (typeof socialPlatforms)[number];

export const socialPlatformMeta: Record<
  SocialPlatform,
  { label: string; shortLabel: string; placeholder: string }
> = {
  instagram: {
    label: "Instagram",
    shortLabel: "IG",
    placeholder: "instagram.com/…",
  },
  youtube: {
    label: "YouTube",
    shortLabel: "YT",
    placeholder: "youtube.com/@…",
  },
  tiktok: {
    label: "TikTok",
    shortLabel: "TT",
    placeholder: "tiktok.com/@…",
  },
};

export interface PageTranslationInput {
  locale: string;
  /** The page's title in this locale, or empty to remove the translation so the store falls back to the default locale. */
  title: string;
  slug: string;
  body: string;
}

export interface PageInput {
  locale: string;
  title: string;
  slug: string;
  body: string;
  isVisible?: boolean;
  /** Whether to link the page from the footer's Help column. */
  linkInFooterHelp?: boolean;
  /** Translations into the store's other locales, saved with the page. */
  translations?: PageTranslationInput[];
}

export type SavePageResult =
  | { pageId: string; error?: undefined }
  | {
      pageId?: undefined;
      error: "not-found" | "slug-taken";
      /** The locale whose URL another page already uses, when the clash is in a translation. */
      locale?: string;
    };

export interface NavigationLinkInput {
  label: string;
  labels?: Record<string, string> | null;
  targetKind: StoreLinkTargetKind;
  pageId?: string | null;
  productId?: string | null;
  collectionId?: string | null;
  url?: string | null;
  isVisible?: boolean;
}

export interface FooterColumnInput {
  heading: string;
  links: NavigationLinkInput[];
}

export interface SocialLinkInput {
  platform: SocialPlatform;
  url: string;
}

export interface StoreNavigationInput {
  headerLinks: NavigationLinkInput[];
  footerColumns: FooterColumnInput[];
  socialLinks: SocialLinkInput[];
}

export type SaveNavigationResult =
  | { ok: true; error?: undefined }
  | {
      ok?: undefined;
      error:
        | "too-many-header-links"
        | "too-many-footer-columns"
        | "too-many-footer-links"
        | "invalid-target"
        | "invalid-url"
        | "invalid-label";
    };

type SavePageErrorCode = Exclude<SavePageResult["error"], undefined>;

function savePageError(code: SavePageErrorCode, locale?: string) {
  return Object.assign(new Error(code), {
    savePageCode: code,
    savePageLocale: locale,
  });
}

function getSavePageError(error: unknown) {
  if (error instanceof Error && "savePageCode" in error) {
    const { savePageCode, savePageLocale } = error as ReturnType<
      typeof savePageError
    >;
    return savePageLocale
      ? { error: savePageCode, locale: savePageLocale }
      : { error: savePageCode };
  }
  return null;
}

function isSlugConstraintError(error: unknown) {
  for (let current = error; current instanceof Error;) {
    const { code, constraint } = current as Error & {
      code?: string;
      constraint?: string;
    };
    if (
      (code === "23505" || code === "23P01") &&
      constraint?.startsWith("store_page_translations")
    ) {
      return true;
    }
    current = current.cause;
  }
  return false;
}

function pickTranslation<T extends { locale: string }>(
  translations: T[],
  locale: string,
) {
  return translations.find((item) => item.locale === locale) ?? translations[0];
}

function hasControlChars(value: string) {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function isValidPath(value: string) {
  if (!value.startsWith("/") || value.startsWith("//")) return false;
  if (value.includes("\\") || hasControlChars(value)) return false;
  return true;
}

function isValidHttpsUrl(value: string) {
  if (hasControlChars(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function isHelpColumnName(name: string | null) {
  return name?.trim().toLowerCase() === "help";
}

/** Lists a store's pages in order, with their default-locale title, slug, translations and navigation placements. */
export async function listOwnerPages(
  db: Database,
  storeId: string,
  locale: string,
) {
  const [rows, links] = await Promise.all([
    db.query.storePages.findMany({
      columns: { id: true, isVisible: true, updatedAt: true },
      where: eq(storePages.storeId, storeId),
      orderBy: [asc(storePages.position), asc(storePages.createdAt)],
      with: {
        translations: {
          columns: { locale: true, title: true, slug: true },
          orderBy: [asc(storePageTranslations.locale)],
        },
      },
    }),
    db
      .select({
        pageId: storeLinks.pageId,
        placement: storeLinks.placement,
        isVisible: storeLinks.isVisible,
      })
      .from(storeLinks)
      .where(
        and(eq(storeLinks.storeId, storeId), eq(storeLinks.targetKind, "page")),
      ),
  ]);

  const headerPageIds = new Set<string>();
  const footerPageIds = new Set<string>();
  for (const link of links) {
    if (!link.pageId || !link.isVisible) continue;
    if (link.placement === "header") headerPageIds.add(link.pageId);
    if (link.placement === "footer") footerPageIds.add(link.pageId);
  }

  return rows.map((row) => {
    const translation = pickTranslation(row.translations, locale);
    return {
      id: row.id,
      title: translation?.title ?? "",
      slug: translation?.slug ?? "",
      isVisible: row.isVisible,
      translatedLocales: row.translations.map((item) => item.locale),
      inHeader: headerPageIds.has(row.id),
      inFooter: footerPageIds.has(row.id),
      updatedAt: row.updatedAt,
    };
  });
}

export type OwnerPageListItem = Awaited<
  ReturnType<typeof listOwnerPages>
>[number];

/** Loads one page of a store with its default-locale fields, other translations and whether it is linked in the footer Help column. */
export async function getOwnerPage(
  db: Database,
  storeId: string,
  pageId: string,
  locale: string,
) {
  const [page, footerLinks] = await Promise.all([
    db.query.storePages.findFirst({
      columns: { id: true, isVisible: true, updatedAt: true },
      where: and(eq(storePages.id, pageId), eq(storePages.storeId, storeId)),
      with: {
        translations: {
          columns: { locale: true, title: true, slug: true, body: true },
          orderBy: [asc(storePageTranslations.locale)],
        },
      },
    }),
    db
      .select({ groupName: storeLinks.groupName })
      .from(storeLinks)
      .where(
        and(
          eq(storeLinks.storeId, storeId),
          eq(storeLinks.placement, "footer"),
          eq(storeLinks.targetKind, "page"),
          eq(storeLinks.pageId, pageId),
        ),
      ),
  ]);
  if (!page) return undefined;

  const translation = page.translations.find((item) => item.locale === locale);
  return {
    id: page.id,
    isVisible: page.isVisible,
    title: translation?.title ?? "",
    slug: translation?.slug ?? "",
    body: translation?.body ?? "",
    translations: page.translations.filter((item) => item.locale !== locale),
    isLinkedInFooterHelp: footerLinks.some((link) =>
      isHelpColumnName(link.groupName),
    ),
    updatedAt: page.updatedAt,
  };
}

export type OwnerPage = NonNullable<Awaited<ReturnType<typeof getOwnerPage>>>;

/** Creates or updates a store page with its translations and optional footer Help link. */
export async function savePage(
  db: Database,
  storeId: string,
  pageId: string | null,
  input: PageInput,
): Promise<SavePageResult> {
  try {
    return await db.transaction(async (tx) => {
      let savedId = pageId;
      if (savedId) {
        const [updated] = await tx
          .update(storePages)
          .set({
            ...(input.isVisible === undefined
              ? {}
              : { isVisible: input.isVisible }),
            updatedAt: new Date(),
          })
          .where(
            and(eq(storePages.id, savedId), eq(storePages.storeId, storeId)),
          )
          .returning({ id: storePages.id });
        if (!updated) throw savePageError("not-found");
      } else {
        const [last] = await tx
          .select({ position: max(storePages.position) })
          .from(storePages)
          .where(eq(storePages.storeId, storeId));
        const [created] = await tx
          .insert(storePages)
          .values({
            storeId,
            isVisible: input.isVisible ?? true,
            position: (last?.position ?? -1) + 1,
          })
          .returning({ id: storePages.id });
        if (!created) throw savePageError("not-found");
        savedId = created.id;
      }

      await savePageTranslation(tx, storeId, savedId, input, false);
      for (const translation of input.translations ?? []) {
        if (translation.locale === input.locale) continue;
        await savePageTranslation(tx, storeId, savedId, translation, true);
      }

      if (input.linkInFooterHelp !== undefined) {
        await syncFooterHelpLink(
          tx,
          storeId,
          savedId,
          input.title,
          input.linkInFooterHelp,
        );
      }

      return { pageId: savedId };
    });
  } catch (error) {
    const known = getSavePageError(error);
    if (known) return known;
    if (isSlugConstraintError(error)) return { error: "slug-taken" };
    throw error;
  }
}

async function savePageTranslation(
  tx: Transaction,
  storeId: string,
  pageId: string,
  translation: PageTranslationInput,
  isOptional: boolean,
) {
  const { locale } = translation;
  if (!translation.title && isOptional) {
    await tx
      .delete(storePageTranslations)
      .where(
        and(
          eq(storePageTranslations.pageId, pageId),
          eq(storePageTranslations.storeId, storeId),
          eq(storePageTranslations.locale, locale),
        ),
      );
    return;
  }

  const [clash] = await tx
    .select({ pageId: storePageTranslations.pageId })
    .from(storePageTranslations)
    .where(
      and(
        eq(storePageTranslations.storeId, storeId),
        eq(storePageTranslations.slug, translation.slug),
        ne(storePageTranslations.pageId, pageId),
      ),
    )
    .limit(1);
  if (clash) {
    throw savePageError("slug-taken", isOptional ? locale : undefined);
  }

  const values = {
    title: translation.title,
    slug: translation.slug,
    body: translation.body,
  };
  await tx
    .insert(storePageTranslations)
    .values({ pageId, storeId, locale, ...values })
    .onConflictDoUpdate({
      target: [storePageTranslations.pageId, storePageTranslations.locale],
      set: values,
    });
}

async function syncFooterHelpLink(
  tx: Transaction,
  storeId: string,
  pageId: string,
  title: string,
  shouldLink: boolean,
) {
  const existingFooterLinks = await tx
    .select({
      id: storeLinks.id,
      groupName: storeLinks.groupName,
      groupPosition: storeLinks.groupPosition,
      position: storeLinks.position,
      pageId: storeLinks.pageId,
    })
    .from(storeLinks)
    .where(
      and(eq(storeLinks.storeId, storeId), eq(storeLinks.placement, "footer")),
    );

  const helpLinks = existingFooterLinks.filter((link) =>
    isHelpColumnName(link.groupName),
  );
  const existingForPage = helpLinks.find((link) => link.pageId === pageId);

  if (!shouldLink) {
    if (existingForPage) {
      await tx
        .delete(storeLinks)
        .where(
          and(
            eq(storeLinks.id, existingForPage.id),
            eq(storeLinks.storeId, storeId),
          ),
        );
    }
    return;
  }

  if (existingForPage) return;

  let groupName = "Help";
  let groupPosition = 0;
  let position = 0;
  if (helpLinks.length > 0) {
    groupName = helpLinks[0]!.groupName ?? "Help";
    groupPosition = helpLinks[0]!.groupPosition;
    position = Math.max(...helpLinks.map((link) => link.position)) + 1;
  } else if (existingFooterLinks.length > 0) {
    const distinctGroups = new Set(
      existingFooterLinks.map((link) => link.groupPosition),
    );
    if (distinctGroups.size >= maxFooterColumns) return;
    groupPosition =
      Math.max(...existingFooterLinks.map((link) => link.groupPosition)) + 1;
  }

  await tx.insert(storeLinks).values({
    storeId,
    placement: "footer",
    groupName,
    groupPosition,
    position,
    label: title,
    targetKind: "page",
    pageId,
    isVisible: true,
  });
}

/** Shows or hides a store page without deleting it. */
export async function setPageVisibility(
  db: Database,
  storeId: string,
  pageId: string,
  isVisible: boolean,
) {
  const [updated] = await db
    .update(storePages)
    .set({ isVisible, updatedAt: new Date() })
    .where(and(eq(storePages.id, pageId), eq(storePages.storeId, storeId)))
    .returning({ id: storePages.id });
  return Boolean(updated);
}

/** Deletes a store page along with its translations and links pointing to it. */
export async function deletePage(
  db: Database,
  storeId: string,
  pageId: string,
) {
  const [deleted] = await db
    .delete(storePages)
    .where(and(eq(storePages.id, pageId), eq(storePages.storeId, storeId)))
    .returning({ id: storePages.id });
  return Boolean(deleted);
}

/** Loads a store's header links, footer columns, social links and selectable targets for the navigation editor. */
export async function getOwnerNavigation(
  db: Database,
  storeId: string,
  locale: string,
) {
  const [linkRows, pageRows, collectionRows, productRows] = await Promise.all([
    db
      .select()
      .from(storeLinks)
      .where(eq(storeLinks.storeId, storeId))
      .orderBy(
        asc(storeLinks.groupPosition),
        asc(storeLinks.position),
        asc(storeLinks.createdAt),
      ),
    db.query.storePages.findMany({
      columns: { id: true, isVisible: true },
      where: eq(storePages.storeId, storeId),
      orderBy: [asc(storePages.position), asc(storePages.createdAt)],
      with: {
        translations: {
          columns: { locale: true, title: true, slug: true },
          orderBy: [asc(storePageTranslations.locale)],
        },
      },
    }),
    db.query.collections.findMany({
      columns: { id: true },
      where: eq(collections.storeId, storeId),
      orderBy: [asc(collections.position), asc(collections.createdAt)],
      with: {
        translations: {
          columns: { locale: true, name: true, slug: true },
          orderBy: [asc(collectionTranslations.locale)],
        },
      },
    }),
    db.query.products.findMany({
      columns: { id: true, status: true },
      where: and(
        eq(products.storeId, storeId),
        ne(products.status, "archived"),
      ),
      with: {
        translations: {
          columns: { locale: true, name: true, slug: true },
          orderBy: [asc(productTranslations.locale)],
        },
      },
    }),
  ]);

  const pageTargets = pageRows.flatMap((row) => {
    const translation = pickTranslation(row.translations, locale);
    if (!translation) return [];
    return [
      {
        id: row.id,
        label: translation.title,
        path: `/pages/${translation.slug}`,
        isVisible: row.isVisible,
      },
    ];
  });
  const collectionTargets = collectionRows.flatMap((row) => {
    const translation = pickTranslation(row.translations, locale);
    if (!translation) return [];
    return [
      {
        id: row.id,
        label: translation.name,
        path: `/collections/${translation.slug}`,
      },
    ];
  });
  const productTargets = productRows
    .flatMap((row) => {
      const translation = pickTranslation(row.translations, locale);
      if (!translation) return [];
      return [
        {
          id: row.id,
          label: translation.name,
          path: `/${translation.slug}`,
          status: row.status,
        },
      ];
    })
    .sort((a, b) => a.label.localeCompare(b.label, locale));

  const pagePaths = new Map(pageTargets.map((item) => [item.id, item.path]));
  const collectionPaths = new Map(
    collectionTargets.map((item) => [item.id, item.path]),
  );
  const productPaths = new Map(
    productTargets.map((item) => [item.id, item.path]),
  );

  function toEditorLink(row: (typeof linkRows)[number]) {
    let displayUrl = row.url ?? "";
    if (row.targetKind === "page" && row.pageId) {
      displayUrl = pagePaths.get(row.pageId) ?? "";
    } else if (row.targetKind === "collection" && row.collectionId) {
      displayUrl = collectionPaths.get(row.collectionId) ?? "";
    } else if (row.targetKind === "product" && row.productId) {
      displayUrl = productPaths.get(row.productId) ?? "";
    }
    return {
      id: row.id,
      label: row.label,
      labels: row.labels ?? null,
      targetKind: row.targetKind,
      pageId: row.pageId,
      productId: row.productId,
      collectionId: row.collectionId,
      url: row.url,
      displayUrl,
      isVisible: row.isVisible,
    };
  }

  const headerLinks = linkRows
    .filter((row) => row.placement === "header")
    .map(toEditorLink);

  const footerColumnMap = new Map<
    string,
    {
      heading: string;
      groupPosition: number;
      links: ReturnType<typeof toEditorLink>[];
    }
  >();
  for (const row of linkRows) {
    if (row.placement !== "footer") continue;
    const heading = row.groupName ?? "";
    const key = `${row.groupPosition}:${heading}`;
    let column = footerColumnMap.get(key);
    if (!column) {
      column = { heading, groupPosition: row.groupPosition, links: [] };
      footerColumnMap.set(key, column);
    }
    column.links.push(toEditorLink(row));
  }
  const footerColumns = [...footerColumnMap.values()]
    .sort((a, b) => a.groupPosition - b.groupPosition)
    .map(({ heading, links }) => ({ heading, links }));

  const socialByPlatform = new Map<SocialPlatform, string>();
  for (const row of linkRows) {
    if (row.placement !== "social" || !row.url) continue;
    if (socialPlatforms.includes(row.groupName as SocialPlatform)) {
      socialByPlatform.set(row.groupName as SocialPlatform, row.url);
    }
  }
  const socialLinks = socialPlatforms.map((platform) => ({
    platform,
    url: socialByPlatform.get(platform) ?? "",
  }));

  return {
    headerLinks,
    footerColumns,
    socialLinks,
    targets: {
      pages: pageTargets,
      collections: collectionTargets,
      products: productTargets,
    },
  };
}

export type OwnerNavigation = Awaited<ReturnType<typeof getOwnerNavigation>>;

/** Replaces a store's header links, footer columns and social links after verifying target ownership and URL safety. */
export async function saveStoreNavigation(
  db: Database,
  storeId: string,
  input: StoreNavigationInput,
): Promise<SaveNavigationResult> {
  if (input.headerLinks.length > maxHeaderLinks) {
    return { error: "too-many-header-links" };
  }
  const nonEmptyColumns = input.footerColumns.filter(
    (column) => column.links.length > 0,
  );
  if (nonEmptyColumns.length > maxFooterColumns) {
    return { error: "too-many-footer-columns" };
  }
  for (const column of nonEmptyColumns) {
    if (column.links.length > maxFooterLinksPerColumn) {
      return { error: "too-many-footer-links" };
    }
  }

  const allNavLinks = [
    ...input.headerLinks,
    ...nonEmptyColumns.flatMap((column) => column.links),
  ];

  const pageIds = new Set<string>();
  const productIds = new Set<string>();
  const collectionIds = new Set<string>();

  for (const link of allNavLinks) {
    const label = link.label.trim();
    if (!label || label.length > 80) return { error: "invalid-label" };
    if (link.targetKind === "page") {
      if (!link.pageId) return { error: "invalid-target" };
      pageIds.add(link.pageId);
    } else if (link.targetKind === "product") {
      if (!link.productId) return { error: "invalid-target" };
      productIds.add(link.productId);
    } else if (link.targetKind === "collection") {
      if (!link.collectionId) return { error: "invalid-target" };
      collectionIds.add(link.collectionId);
    } else if (link.targetKind === "path") {
      if (!link.url || !isValidPath(link.url)) return { error: "invalid-url" };
    } else if (link.targetKind === "url") {
      if (!link.url || !isValidHttpsUrl(link.url)) {
        return { error: "invalid-url" };
      }
    } else {
      return { error: "invalid-target" };
    }
  }

  const socialRows: { platform: SocialPlatform; url: string }[] = [];
  const seenSocial = new Set<SocialPlatform>();
  for (const item of input.socialLinks) {
    if (
      !socialPlatforms.includes(item.platform) ||
      seenSocial.has(item.platform)
    ) {
      return { error: "invalid-target" };
    }
    const url = item.url.trim();
    if (!url) continue;
    if (!isValidHttpsUrl(url)) return { error: "invalid-url" };
    seenSocial.add(item.platform);
    socialRows.push({ platform: item.platform, url });
  }

  return db.transaction(async (tx) => {
    if (pageIds.size > 0) {
      const ownedPages = await tx
        .select({ id: storePages.id })
        .from(storePages)
        .where(
          and(
            eq(storePages.storeId, storeId),
            inArray(storePages.id, [...pageIds]),
          ),
        );
      if (ownedPages.length !== pageIds.size) {
        return { error: "invalid-target" as const };
      }
    }

    if (productIds.size > 0) {
      const ownedProducts = await tx
        .select({ id: products.id })
        .from(products)
        .where(
          and(
            eq(products.storeId, storeId),
            inArray(products.id, [...productIds]),
          ),
        );
      if (ownedProducts.length !== productIds.size) {
        return { error: "invalid-target" as const };
      }
    }

    if (collectionIds.size > 0) {
      const ownedCollections = await tx
        .select({ id: collections.id })
        .from(collections)
        .where(
          and(
            eq(collections.storeId, storeId),
            inArray(collections.id, [...collectionIds]),
          ),
        );
      if (ownedCollections.length !== collectionIds.size) {
        return { error: "invalid-target" as const };
      }
    }

    await tx.delete(storeLinks).where(eq(storeLinks.storeId, storeId));

    const toInsert: (typeof storeLinks.$inferInsert)[] = [];

    for (const [position, link] of input.headerLinks.entries()) {
      toInsert.push(toLinkRow(storeId, "header", null, 0, position, link));
    }

    for (const [groupPosition, column] of nonEmptyColumns.entries()) {
      const heading = column.heading.trim().slice(0, 60) || "Links";
      for (const [position, link] of column.links.entries()) {
        toInsert.push(
          toLinkRow(storeId, "footer", heading, groupPosition, position, link),
        );
      }
    }

    for (const [position, social] of socialRows.entries()) {
      toInsert.push({
        storeId,
        placement: "social",
        groupName: social.platform,
        groupPosition: 0,
        position,
        label: socialPlatformMeta[social.platform].label,
        targetKind: "url",
        url: social.url,
        isVisible: true,
      });
    }

    if (toInsert.length > 0) {
      await tx.insert(storeLinks).values(toInsert);
    }

    return { ok: true as const };
  });
}

function toLinkRow(
  storeId: string,
  placement: "header" | "footer",
  groupName: string | null,
  groupPosition: number,
  position: number,
  link: NavigationLinkInput,
): typeof storeLinks.$inferInsert {
  const base = {
    storeId,
    placement,
    groupName,
    groupPosition,
    position,
    label: link.label.trim(),
    labels: link.labels ?? null,
    targetKind: link.targetKind,
    isVisible: link.isVisible ?? true,
    pageId: null as string | null,
    productId: null as string | null,
    collectionId: null as string | null,
    url: null as string | null,
  };
  if (link.targetKind === "page")
    return { ...base, pageId: link.pageId ?? null };
  if (link.targetKind === "product") {
    return { ...base, productId: link.productId ?? null };
  }
  if (link.targetKind === "collection") {
    return { ...base, collectionId: link.collectionId ?? null };
  }
  return { ...base, url: link.url ?? null };
}
