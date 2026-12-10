import {
  defaultLatestPosts,
  type OwnerStoreSection,
  type StoreSectionKind,
} from "@skateshop/db/sections";

import type { Locale } from "@/lib/locales";

import { getLanguageName } from "@/lib/format";

export interface SectionKindMeta {
  kind: StoreSectionKind;
  label: string;
  description: string;
}

export const sectionKindOptions: readonly SectionKindMeta[] = [
  {
    kind: "announcement_bar",
    label: "Announcement bar",
    description: "A line of text above the header.",
  },
  {
    kind: "cover",
    label: "Cover",
    description: "Headline and tagline on the accent or a photo.",
  },
  {
    kind: "featured_products",
    label: "Featured products",
    description: "Up to eight products you pick.",
  },
  {
    kind: "product_grid",
    label: "Product grid",
    description: "Every active product, with sort.",
  },
  {
    kind: "image_with_text",
    label: "Image with text",
    description: "A photo beside a heading, text and a button.",
  },
  {
    kind: "rich_text",
    label: "Rich text",
    description: "A heading and paragraphs.",
  },
  {
    kind: "latest_posts",
    label: "Latest posts",
    description: "Your newest blog posts.",
  },
];

export const sectionKindLabels: Record<StoreSectionKind, string> = {
  announcement_bar: "Announcement bar",
  cover: "Cover",
  featured_products: "Featured products",
  product_grid: "Product grid",
  image_with_text: "Image with text",
  rich_text: "Rich text",
  latest_posts: "Latest posts",
};

export function createBlankSection(kind: StoreSectionKind): OwnerStoreSection {
  const id = crypto.randomUUID();
  switch (kind) {
    case "announcement_bar":
      return {
        id,
        kind: "announcement_bar",
        isHidden: false,
        settings: { link: null },
        translations: {},
      };
    case "cover":
      return {
        id,
        kind: "cover",
        isHidden: false,
        settings: { background: "accent", imageUrl: null, imageKey: null },
        translations: {},
      };
    case "featured_products":
      return {
        id,
        kind: "featured_products",
        isHidden: false,
        settings: { productIds: [] },
        translations: {},
      };
    case "product_grid":
      return {
        id,
        kind: "product_grid",
        isHidden: false,
        settings: {},
        translations: {},
      };
    case "image_with_text":
      return {
        id,
        kind: "image_with_text",
        isHidden: false,
        settings: {
          imageUrl: null,
          imageKey: null,
          layout: "image_left",
          link: null,
        },
        translations: {},
      };
    case "rich_text":
      return {
        id,
        kind: "rich_text",
        isHidden: false,
        settings: {},
        translations: {},
      };
    case "latest_posts":
      return {
        id,
        kind: "latest_posts",
        isHidden: false,
        settings: { count: defaultLatestPosts },
        translations: {},
      };
  }
}

function formatProductCount(count: number) {
  return count === 1 ? "1 product" : `${count} products`;
}

export function getSectionSummary(
  section: OwnerStoreSection,
  defaultLocale: Locale,
  storeName: string,
  activeProductCount: number,
) {
  switch (section.kind) {
    case "announcement_bar":
      return section.translations[defaultLocale]?.text?.trim() || "No text yet";
    case "cover":
      return section.translations[defaultLocale]?.heading?.trim() || storeName;
    case "featured_products": {
      const heading =
        section.translations[defaultLocale]?.heading?.trim() || "Featured";
      return `${heading} · ${formatProductCount(section.settings.productIds.length)}`;
    }
    case "product_grid": {
      const heading =
        section.translations[defaultLocale]?.heading?.trim() || "All products";
      return `${heading} · ${activeProductCount}`;
    }
    case "image_with_text":
      return (
        section.translations[defaultLocale]?.heading?.trim() || "No heading yet"
      );
    case "rich_text":
      return (
        section.translations[defaultLocale]?.heading?.trim() || "No heading yet"
      );
    case "latest_posts": {
      const heading = section.translations[defaultLocale]?.heading?.trim();
      const { count } = section.settings;
      const postCount = count === 1 ? "1 post" : `${count} posts`;
      return heading ? `${heading} · ${postCount}` : postCount;
    }
  }
}

export function getPrimaryFieldKey(section: OwnerStoreSection) {
  return section.kind === "announcement_bar" ? "text" : "heading";
}

export function getLocaleValue(
  section: OwnerStoreSection,
  locale: Locale,
  field: string,
) {
  const translations = section.translations as Record<
    string,
    Record<string, string | undefined> | undefined
  >;
  return translations[locale]?.[field] ?? "";
}

export function isLocaleMissingPrimaryText(
  section: OwnerStoreSection,
  locale: Locale,
  defaultLocale: Locale,
) {
  if (locale === defaultLocale) return false;
  const field = getPrimaryFieldKey(section);
  const defaultValue = getLocaleValue(section, defaultLocale, field).trim();
  if (!defaultValue) return false;
  return !getLocaleValue(section, locale, field).trim();
}

export function getLocaleTitle(locale: Locale) {
  const name = getLanguageName(locale) ?? locale;
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}

const englishLanguageNames = new Intl.DisplayNames(["en"], {
  type: "language",
});

export function getMissingTranslationNote(
  section: OwnerStoreSection,
  locales: Locale[],
  defaultLocale: Locale,
  activeLocale: Locale,
) {
  if (locales.length <= 1) return null;
  const missingLocale =
    activeLocale !== defaultLocale &&
    isLocaleMissingPrimaryText(section, activeLocale, defaultLocale)
      ? activeLocale
      : locales.find((locale) =>
          isLocaleMissingPrimaryText(section, locale, defaultLocale),
        );
  if (!missingLocale) return null;

  const nativeName = getLocaleTitle(missingLocale);
  const englishName = englishLanguageNames.of(missingLocale) ?? nativeName;
  const defaultName = englishLanguageNames.of(defaultLocale) ?? defaultLocale;
  const fieldWord = section.kind === "announcement_bar" ? "text" : "heading";

  return `${nativeName} has no ${fieldWord} yet, so buyers reading ${englishName} see the ${defaultName} text.`;
}
