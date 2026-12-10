import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import * as z from "zod";

import type { Database } from "./index.ts";

import {
  productImages,
  products,
  productTranslations,
  stores,
  type StoreSectionKind,
  storeSectionKinds,
  storeSections,
  storeSectionTranslations,
} from "./schema/index.ts";

export { type StoreSectionKind, storeSectionKinds };

export const maxStoreSections = 24;
export const maxFeaturedProducts = 8;
export const maxAnnouncementTextLength = 160;
export const maxSectionHeadingLength = 80;
export const maxCoverTaglineLength = 160;
export const maxRichTextHeadingLength = 120;
export const maxImageWithTextBodyLength = 1000;
export const maxRichTextBodyLength = 4000;
export const maxButtonLabelLength = 40;
export const maxLatestPosts = 6;
export const defaultLatestPosts = 3;
export const maxSectionLinkLength = 300;
export const maxSectionImageUrlLength = 2048;

const defaultCoverSectionId = "00000000-0000-4000-8000-000000000001";
const defaultProductGridSectionId = "00000000-0000-4000-8000-000000000002";

function hasControlChars(value: string) {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/** Checks whether a section link is a safe store-relative path or http(s) URL. */
export function normalizeSectionLink(value: string | null | undefined) {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return null;
  if (trimmed.length > maxSectionLinkLength || hasControlChars(trimmed)) {
    return undefined;
  }
  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//") || trimmed.includes("\\")) return undefined;
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return undefined;
    }
    return parsed.href;
  } catch {
    return undefined;
  }
}

export function normalizeImageUrl(value: string | null | undefined) {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return null;
  if (trimmed.length > maxSectionImageUrlLength || hasControlChars(trimmed)) {
    return undefined;
  }
  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//") || trimmed.includes("\\")) return undefined;
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return undefined;
    const isUploadthingHost =
      parsed.hostname === "utfs.io" || parsed.hostname.endsWith(".ufs.sh");
    if (!isUploadthingHost || !parsed.pathname.startsWith("/f/")) {
      return undefined;
    }
    return parsed.href;
  } catch {
    return undefined;
  }
}

const sectionLinkSchema = z
  .string()
  .nullable()
  .optional()
  .transform((value, ctx) => {
    const normalized = normalizeSectionLink(value);
    if (normalized === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "Use a store path starting with / or an https:// link.",
      });
      return z.NEVER;
    }
    return normalized;
  });

const sectionImageUrlSchema = z
  .string()
  .nullable()
  .optional()
  .transform((value, ctx) => {
    const normalized = normalizeImageUrl(value);
    if (normalized === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "Use an uploaded store image or a relative image path.",
      });
      return z.NEVER;
    }
    return normalized;
  });

const sectionImageKeySchema = z
  .string()
  .max(500)
  .nullable()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
  });

function trimmedText(max: number) {
  return z
    .string()
    .optional()
    .transform((value) => {
      const trimmed = value?.trim() ?? "";
      return trimmed ? trimmed.slice(0, max) : undefined;
    });
}

function trimmedMultilineText(max: number) {
  return z
    .string()
    .optional()
    .transform((value) => {
      const normalized = (value ?? "").replace(/\r\n?/g, "\n").trim();
      return normalized ? normalized.slice(0, max) : undefined;
    });
}

export const announcementBarSettingsSchema = z.object({
  link: sectionLinkSchema.default(null),
});

export const announcementBarTranslationSchema = z.object({
  text: trimmedText(maxAnnouncementTextLength),
});

export const coverSettingsSchema = z
  .object({
    background: z.enum(["accent", "photo"]).default("accent"),
    imageUrl: sectionImageUrlSchema.default(null),
    imageKey: sectionImageKeySchema.default(null),
  })
  .transform((value) =>
    value.background === "photo" && value.imageUrl
      ? value
      : {
          background: value.background,
          imageUrl: value.background === "photo" ? value.imageUrl : null,
          imageKey: value.background === "photo" ? value.imageKey : null,
        },
  );

export const coverTranslationSchema = z.object({
  heading: trimmedText(maxSectionHeadingLength),
  body: trimmedText(maxCoverTaglineLength),
});

export const featuredProductsSettingsSchema = z.object({
  productIds: z
    .array(z.uuid())
    .default([])
    .transform((ids) => [...new Set(ids)].slice(0, maxFeaturedProducts)),
});

export const featuredProductsTranslationSchema = z.object({
  heading: trimmedText(maxSectionHeadingLength),
});

export const productGridSettingsSchema = z.object({});

export const productGridTranslationSchema = z.object({
  heading: trimmedText(maxSectionHeadingLength),
});

export const imageWithTextSettingsSchema = z.object({
  imageUrl: sectionImageUrlSchema.default(null),
  imageKey: sectionImageKeySchema.default(null),
  layout: z.enum(["image_left", "image_right"]).default("image_left"),
  link: sectionLinkSchema.default(null),
});

export const imageWithTextTranslationSchema = z.object({
  heading: trimmedText(maxSectionHeadingLength),
  body: trimmedMultilineText(maxImageWithTextBodyLength),
  buttonLabel: trimmedText(maxButtonLabelLength),
});

export const richTextSettingsSchema = z.object({});

export const richTextTranslationSchema = z.object({
  heading: trimmedText(maxRichTextHeadingLength),
  body: trimmedMultilineText(maxRichTextBodyLength),
});

export const latestPostsSettingsSchema = z.object({
  count: z
    .number()
    .int()
    .min(1)
    .max(maxLatestPosts)
    .default(defaultLatestPosts),
});

export const latestPostsTranslationSchema = z.object({
  heading: trimmedText(maxSectionHeadingLength),
});

export type AnnouncementBarSettings = z.output<
  typeof announcementBarSettingsSchema
>;
export type AnnouncementBarTranslation = z.output<
  typeof announcementBarTranslationSchema
>;
export type CoverSettings = z.output<typeof coverSettingsSchema>;
export type CoverTranslation = z.output<typeof coverTranslationSchema>;
export type FeaturedProductsSettings = z.output<
  typeof featuredProductsSettingsSchema
>;
export type FeaturedProductsTranslation = z.output<
  typeof featuredProductsTranslationSchema
>;
export type ProductGridSettings = z.output<typeof productGridSettingsSchema>;
export type ProductGridTranslation = z.output<
  typeof productGridTranslationSchema
>;
export type ImageWithTextSettings = z.output<
  typeof imageWithTextSettingsSchema
>;
export type ImageWithTextTranslation = z.output<
  typeof imageWithTextTranslationSchema
>;
export type RichTextSettings = z.output<typeof richTextSettingsSchema>;
export type RichTextTranslation = z.output<typeof richTextTranslationSchema>;
export type LatestPostsSettings = z.output<typeof latestPostsSettingsSchema>;
export type LatestPostsTranslation = z.output<
  typeof latestPostsTranslationSchema
>;

export type OwnerStoreSection =
  | {
      id: string;
      kind: "announcement_bar";
      isHidden: boolean;
      settings: AnnouncementBarSettings;
      translations: Record<string, AnnouncementBarTranslation>;
    }
  | {
      id: string;
      kind: "cover";
      isHidden: boolean;
      settings: CoverSettings;
      translations: Record<string, CoverTranslation>;
    }
  | {
      id: string;
      kind: "featured_products";
      isHidden: boolean;
      settings: FeaturedProductsSettings;
      translations: Record<string, FeaturedProductsTranslation>;
    }
  | {
      id: string;
      kind: "product_grid";
      isHidden: boolean;
      settings: ProductGridSettings;
      translations: Record<string, ProductGridTranslation>;
    }
  | {
      id: string;
      kind: "image_with_text";
      isHidden: boolean;
      settings: ImageWithTextSettings;
      translations: Record<string, ImageWithTextTranslation>;
    }
  | {
      id: string;
      kind: "rich_text";
      isHidden: boolean;
      settings: RichTextSettings;
      translations: Record<string, RichTextTranslation>;
    }
  | {
      id: string;
      kind: "latest_posts";
      isHidden: boolean;
      settings: LatestPostsSettings;
      translations: Record<string, LatestPostsTranslation>;
    };

export const ownerSectionInputSchema = z.discriminatedUnion("kind", [
  z.object({
    id: z.string().min(1),
    kind: z.literal("announcement_bar"),
    isHidden: z.boolean().default(false),
    settings: announcementBarSettingsSchema,
    translations: z
      .record(z.string(), announcementBarTranslationSchema)
      .default({}),
  }),
  z.object({
    id: z.string().min(1),
    kind: z.literal("cover"),
    isHidden: z.boolean().default(false),
    settings: coverSettingsSchema,
    translations: z.record(z.string(), coverTranslationSchema).default({}),
  }),
  z.object({
    id: z.string().min(1),
    kind: z.literal("featured_products"),
    isHidden: z.boolean().default(false),
    settings: featuredProductsSettingsSchema,
    translations: z
      .record(z.string(), featuredProductsTranslationSchema)
      .default({}),
  }),
  z.object({
    id: z.string().min(1),
    kind: z.literal("product_grid"),
    isHidden: z.boolean().default(false),
    settings: productGridSettingsSchema,
    translations: z
      .record(z.string(), productGridTranslationSchema)
      .default({}),
  }),
  z.object({
    id: z.string().min(1),
    kind: z.literal("image_with_text"),
    isHidden: z.boolean().default(false),
    settings: imageWithTextSettingsSchema,
    translations: z
      .record(z.string(), imageWithTextTranslationSchema)
      .default({}),
  }),
  z.object({
    id: z.string().min(1),
    kind: z.literal("rich_text"),
    isHidden: z.boolean().default(false),
    settings: richTextSettingsSchema,
    translations: z.record(z.string(), richTextTranslationSchema).default({}),
  }),
  z.object({
    id: z.string().min(1),
    kind: z.literal("latest_posts"),
    isHidden: z.boolean().default(false),
    settings: latestPostsSettingsSchema,
    translations: z
      .record(z.string(), latestPostsTranslationSchema)
      .default({}),
  }),
]);

export const saveStoreSectionsInputSchema = z
  .array(ownerSectionInputSchema)
  .min(1, "Keep at least one section on your home page.")
  .max(maxStoreSections);

export interface LegacyCoverSource {
  defaultLocale: string;
  locales: readonly string[];
  coverImage: string | null;
  coverImageKey?: string | null;
  coverHeadline: Record<string, string> | null;
  coverTagline: Record<string, string> | null;
}

function stripEmptyFields(value: Record<string, unknown>) {
  const cleaned: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (entry !== undefined && entry !== "") cleaned[key] = entry;
  }
  return cleaned;
}

function parseSettingsByKind(
  kind: StoreSectionKind,
  raw: Record<string, unknown>,
) {
  switch (kind) {
    case "announcement_bar":
      return announcementBarSettingsSchema.catch({ link: null }).parse(raw);
    case "cover":
      return coverSettingsSchema
        .catch({ background: "accent", imageUrl: null, imageKey: null })
        .parse(raw);
    case "featured_products":
      return featuredProductsSettingsSchema
        .catch({ productIds: [] })
        .parse(raw);
    case "product_grid":
      return productGridSettingsSchema.catch({}).parse(raw);
    case "image_with_text":
      return imageWithTextSettingsSchema
        .catch({
          imageUrl: null,
          imageKey: null,
          layout: "image_left",
          link: null,
        })
        .parse(raw);
    case "rich_text":
      return richTextSettingsSchema.catch({}).parse(raw);
    case "latest_posts":
      return latestPostsSettingsSchema
        .catch({ count: defaultLatestPosts })
        .parse(raw);
  }
}

function parseTranslationByKind(
  kind: StoreSectionKind,
  raw: Record<string, unknown>,
) {
  switch (kind) {
    case "announcement_bar":
      return announcementBarTranslationSchema
        .catch({ text: undefined })
        .parse(raw);
    case "cover":
      return coverTranslationSchema
        .catch({ heading: undefined, body: undefined })
        .parse(raw);
    case "featured_products":
      return featuredProductsTranslationSchema
        .catch({ heading: undefined })
        .parse(raw);
    case "product_grid":
      return productGridTranslationSchema
        .catch({ heading: undefined })
        .parse(raw);
    case "image_with_text":
      return imageWithTextTranslationSchema
        .catch({ heading: undefined, body: undefined, buttonLabel: undefined })
        .parse(raw);
    case "rich_text":
      return richTextTranslationSchema
        .catch({ heading: undefined, body: undefined })
        .parse(raw);
    case "latest_posts":
      return latestPostsTranslationSchema
        .catch({ heading: undefined })
        .parse(raw);
  }
}

function buildLegacyCoverTranslations(
  store: LegacyCoverSource,
): Record<string, CoverTranslation> {
  const translations: Record<string, CoverTranslation> = {};
  for (const locale of store.locales) {
    const heading = store.coverHeadline?.[locale]?.trim() || undefined;
    const body = store.coverTagline?.[locale]?.trim() || undefined;
    if (heading || body) translations[locale] = { heading, body };
  }
  return translations;
}

/** Builds the default cover and product grid layout from a store's existing cover columns. */
export function buildDefaultStoreSections(
  store: LegacyCoverSource,
): OwnerStoreSection[] {
  return [
    {
      id: defaultCoverSectionId,
      kind: "cover",
      isHidden: false,
      settings: {
        background: store.coverImage ? "photo" : "accent",
        imageUrl: store.coverImage ?? null,
        imageKey: store.coverImageKey ?? null,
      },
      translations: buildLegacyCoverTranslations(store),
    },
    {
      id: defaultProductGridSectionId,
      kind: "product_grid",
      isHidden: false,
      settings: {},
      translations: {},
    },
  ];
}

function hydrateOwnerRow(row: {
  id: string;
  kind: StoreSectionKind;
  isHidden: boolean;
  settings: Record<string, unknown>;
  translations: { locale: string; content: Record<string, unknown> }[];
}): OwnerStoreSection {
  const translations: Record<string, Record<string, unknown>> = {};
  for (const translation of row.translations) {
    const parsed = stripEmptyFields(
      parseTranslationByKind(row.kind, translation.content),
    );
    if (Object.keys(parsed).length > 0) {
      translations[translation.locale] = parsed;
    }
  }
  const settings = parseSettingsByKind(row.kind, row.settings);
  return {
    id: row.id,
    kind: row.kind,
    isHidden: row.isHidden,
    settings,
    translations,
  } as OwnerStoreSection;
}

/** Lists a store's home page sections for the dashboard editor, falling back to the default layout when none are saved. */
export async function listOwnerStoreSections(
  db: Database,
  store: LegacyCoverSource & { id: string },
): Promise<OwnerStoreSection[]> {
  const rows = await db.query.storeSections.findMany({
    columns: { id: true, kind: true, isHidden: true, settings: true },
    where: eq(storeSections.storeId, store.id),
    orderBy: [asc(storeSections.position), asc(storeSections.createdAt)],
    with: {
      translations: {
        columns: { locale: true, content: true },
        orderBy: [asc(storeSectionTranslations.locale)],
      },
    },
  });
  if (rows.length === 0) return buildDefaultStoreSections(store);
  return rows.map(hydrateOwnerRow);
}

export interface LocalizedField {
  value: string;
  locale: string;
}

export type StorefrontHomeSection =
  | {
      id: string;
      kind: "announcement_bar";
      text: LocalizedField | null;
      link: string | null;
    }
  | {
      id: string;
      kind: "cover";
      background: "accent" | "photo";
      imageUrl: string | null;
      heading: LocalizedField | null;
      body: LocalizedField | null;
    }
  | {
      id: string;
      kind: "featured_products";
      heading: LocalizedField | null;
      productIds: string[];
    }
  | {
      id: string;
      kind: "product_grid";
      heading: LocalizedField | null;
    }
  | {
      id: string;
      kind: "image_with_text";
      imageUrl: string | null;
      layout: "image_left" | "image_right";
      link: string | null;
      heading: LocalizedField | null;
      body: LocalizedField | null;
      buttonLabel: LocalizedField | null;
    }
  | {
      id: string;
      kind: "rich_text";
      heading: LocalizedField | null;
      body: LocalizedField | null;
    }
  | {
      id: string;
      kind: "latest_posts";
      heading: LocalizedField | null;
      count: number;
    };

function pickLocalizedField(
  translations: Record<string, Record<string, string | undefined>>,
  field: string,
  locale: string,
  defaultLocale: string,
): LocalizedField | null {
  const direct = translations[locale]?.[field]?.trim();
  if (direct) return { value: direct, locale };
  const fallback = translations[defaultLocale]?.[field]?.trim();
  if (fallback) return { value: fallback, locale: defaultLocale };
  for (const [entryLocale, content] of Object.entries(translations)) {
    const value = content[field]?.trim();
    if (value) return { value, locale: entryLocale };
  }
  return null;
}

function toStorefrontSection(
  section: OwnerStoreSection,
  locale: string,
  defaultLocale: string,
): StorefrontHomeSection {
  const translations = section.translations as Record<
    string,
    Record<string, string | undefined>
  >;
  switch (section.kind) {
    case "announcement_bar":
      return {
        id: section.id,
        kind: "announcement_bar",
        text: pickLocalizedField(translations, "text", locale, defaultLocale),
        link: section.settings.link,
      };
    case "cover":
      return {
        id: section.id,
        kind: "cover",
        background: section.settings.background,
        imageUrl:
          section.settings.background === "photo"
            ? section.settings.imageUrl
            : null,
        heading: pickLocalizedField(
          translations,
          "heading",
          locale,
          defaultLocale,
        ),
        body: pickLocalizedField(translations, "body", locale, defaultLocale),
      };
    case "featured_products":
      return {
        id: section.id,
        kind: "featured_products",
        heading: pickLocalizedField(
          translations,
          "heading",
          locale,
          defaultLocale,
        ),
        productIds: section.settings.productIds,
      };
    case "product_grid":
      return {
        id: section.id,
        kind: "product_grid",
        heading: pickLocalizedField(
          translations,
          "heading",
          locale,
          defaultLocale,
        ),
      };
    case "image_with_text":
      return {
        id: section.id,
        kind: "image_with_text",
        imageUrl: section.settings.imageUrl,
        layout: section.settings.layout,
        link: section.settings.link,
        heading: pickLocalizedField(
          translations,
          "heading",
          locale,
          defaultLocale,
        ),
        body: pickLocalizedField(translations, "body", locale, defaultLocale),
        buttonLabel: pickLocalizedField(
          translations,
          "buttonLabel",
          locale,
          defaultLocale,
        ),
      };
    case "rich_text":
      return {
        id: section.id,
        kind: "rich_text",
        heading: pickLocalizedField(
          translations,
          "heading",
          locale,
          defaultLocale,
        ),
        body: pickLocalizedField(translations, "body", locale, defaultLocale),
      };
    case "latest_posts":
      return {
        id: section.id,
        kind: "latest_posts",
        heading: pickLocalizedField(
          translations,
          "heading",
          locale,
          defaultLocale,
        ),
        count: section.settings.count,
      };
  }
}

/** Lists visible home page sections for a storefront in a locale, falling back to the default layout only when the store has no saved sections. */
export async function listStorefrontHomeSections(
  db: Database,
  store: LegacyCoverSource & { id: string },
  locale: string,
): Promise<StorefrontHomeSection[]> {
  const rows = await db.query.storeSections.findMany({
    columns: { id: true, kind: true, isHidden: true, settings: true },
    where: eq(storeSections.storeId, store.id),
    orderBy: [asc(storeSections.position), asc(storeSections.createdAt)],
    with: {
      translations: {
        columns: { locale: true, content: true },
        orderBy: [asc(storeSectionTranslations.locale)],
      },
    },
  });

  const sections =
    rows.length === 0
      ? buildDefaultStoreSections(store)
      : rows.filter((row) => !row.isHidden).map(hydrateOwnerRow);

  return sections.map((section) =>
    toStorefrontSection(section, locale, store.defaultLocale),
  );
}

function getSectionImageKey(section: {
  kind: StoreSectionKind;
  settings: Record<string, unknown>;
}) {
  if (section.kind !== "cover" && section.kind !== "image_with_text") {
    return null;
  }
  const key = section.settings.imageKey;
  return typeof key === "string" && key.trim() ? key.trim() : null;
}

function extractLegacyCoverFields(sections: OwnerStoreSection[]) {
  const cover =
    sections.find(
      (section): section is Extract<OwnerStoreSection, { kind: "cover" }> =>
        section.kind === "cover" && !section.isHidden,
    ) ??
    sections.find(
      (section): section is Extract<OwnerStoreSection, { kind: "cover" }> =>
        section.kind === "cover",
    );

  if (!cover) {
    return {
      coverImage: null,
      coverImageKey: null,
      coverHeadline: null,
      coverTagline: null,
    };
  }

  const headlines: Record<string, string> = {};
  const taglines: Record<string, string> = {};
  for (const [locale, content] of Object.entries(cover.translations)) {
    if (content.heading) headlines[locale] = content.heading;
    if (content.body) taglines[locale] = content.body;
  }

  return {
    coverImage:
      cover.settings.background === "photo" ? cover.settings.imageUrl : null,
    coverImageKey:
      cover.settings.background === "photo" ? cover.settings.imageKey : null,
    coverHeadline: Object.keys(headlines).length > 0 ? headlines : null,
    coverTagline: Object.keys(taglines).length > 0 ? taglines : null,
  };
}

export interface SaveStoreSectionsResult {
  sections: OwnerStoreSection[];
  removedImageKeys: string[];
}

/** Replaces a store's home page sections in one transaction, validating products and locales for tenant safety and returning any image keys that were removed. */
export async function saveStoreSections(
  db: Database,
  storeId: string,
  rawSections: unknown,
): Promise<SaveStoreSectionsResult | null> {
  const parsed = saveStoreSectionsInputSchema.parse(rawSections);

  return db.transaction(async (tx) => {
    const [store] = await tx
      .select({
        id: stores.id,
        defaultLocale: stores.defaultLocale,
        locales: stores.locales,
        coverImageKey: stores.coverImageKey,
      })
      .from(stores)
      .where(and(eq(stores.id, storeId), isNull(stores.archivedAt)))
      .for("update");
    if (!store) return null;

    const allowedLocales = new Set(store.locales);
    const existingRows = await tx
      .select({
        id: storeSections.id,
        kind: storeSections.kind,
        settings: storeSections.settings,
      })
      .from(storeSections)
      .where(eq(storeSections.storeId, store.id));
    const existingIds = new Set(existingRows.map((row) => row.id));

    const previousKeys = new Set<string>();
    if (store.coverImageKey) previousKeys.add(store.coverImageKey);
    for (const row of existingRows) {
      const key = getSectionImageKey(row);
      if (key) previousKeys.add(key);
    }

    const requestedProductIds = [
      ...new Set(
        parsed.flatMap((section) =>
          section.kind === "featured_products"
            ? section.settings.productIds
            : [],
        ),
      ),
    ];
    const validProductIds = new Set<string>();
    if (requestedProductIds.length > 0) {
      const ownedProducts = await tx
        .select({ id: products.id })
        .from(products)
        .where(
          and(
            eq(products.storeId, store.id),
            inArray(products.id, requestedProductIds),
          ),
        );
      for (const product of ownedProducts) validProductIds.add(product.id);
    }

    const usedIds = new Set<string>();
    const normalized: OwnerStoreSection[] = parsed.map((section) => {
      const id =
        existingIds.has(section.id) && !usedIds.has(section.id)
          ? section.id
          : crypto.randomUUID();
      usedIds.add(id);

      const translations: Record<string, Record<string, unknown>> = {};
      for (const [locale, content] of Object.entries(section.translations)) {
        if (!allowedLocales.has(locale)) continue;
        const cleaned = stripEmptyFields(content);
        if (Object.keys(cleaned).length > 0) translations[locale] = cleaned;
      }

      if (section.kind === "featured_products") {
        return {
          ...section,
          id,
          settings: {
            productIds: section.settings.productIds.filter((productId) =>
              validProductIds.has(productId),
            ),
          },
          translations: translations as Record<
            string,
            FeaturedProductsTranslation
          >,
        };
      }

      return {
        ...section,
        id,
        translations,
      } as OwnerStoreSection;
    });

    await tx.delete(storeSections).where(eq(storeSections.storeId, store.id));

    if (normalized.length > 0) {
      await tx.insert(storeSections).values(
        normalized.map((section, position) => ({
          id: section.id,
          storeId: store.id,
          kind: section.kind,
          position,
          isHidden: section.isHidden,
          settings: section.settings as Record<string, unknown>,
        })),
      );

      const translationRows = normalized.flatMap((section) =>
        Object.entries(section.translations).map(([locale, content]) => ({
          sectionId: section.id,
          storeId: store.id,
          locale,
          content: content as Record<string, unknown>,
        })),
      );
      if (translationRows.length > 0) {
        await tx.insert(storeSectionTranslations).values(translationRows);
      }
    }

    const legacyCover = extractLegacyCoverFields(normalized);
    await tx.update(stores).set(legacyCover).where(eq(stores.id, store.id));

    const retainedKeys = new Set<string>();
    if (legacyCover.coverImageKey) retainedKeys.add(legacyCover.coverImageKey);
    for (const section of normalized) {
      const key = getSectionImageKey(section);
      if (key) retainedKeys.add(key);
    }

    const removedImageKeys = [...previousKeys].filter(
      (key) => !retainedKeys.has(key),
    );

    return { sections: normalized, removedImageKeys };
  });
}

export interface SectionProductOption {
  id: string;
  name: string;
  status: "draft" | "active" | "archived";
  imageUrl: string | null;
}

/** Lists a store's non-archived products for picking featured products in the home page editor. */
export async function listSectionProductOptions(
  db: Database,
  store: { id: string; defaultLocale: string },
): Promise<SectionProductOption[]> {
  const rows = await db.query.products.findMany({
    columns: { id: true, status: true },
    where: and(
      eq(products.storeId, store.id),
      inArray(products.status, ["active", "draft"]),
    ),
    with: {
      translations: {
        columns: { locale: true, name: true },
        orderBy: [asc(productTranslations.locale)],
      },
      images: {
        columns: { url: true },
        orderBy: [asc(productImages.position), asc(productImages.createdAt)],
        limit: 1,
      },
    },
  });

  const collator = new Intl.Collator(store.defaultLocale);
  return rows
    .map((row) => {
      const name =
        row.translations.find(
          (translation) => translation.locale === store.defaultLocale,
        )?.name ??
        row.translations[0]?.name ??
        "Untitled product";
      return {
        id: row.id,
        name,
        status: row.status,
        imageUrl: row.images[0]?.url ?? null,
      };
    })
    .sort((a, b) => collator.compare(a.name, b.name));
}
