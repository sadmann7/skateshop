import type { StorefrontHomeSection } from "@skateshop/db/sections";

import { cn } from "@skateshop/ui/lib/utils";
import Image from "next/image";
import Link from "next/link";
import { Fragment, Suspense } from "react";

import type { Translator } from "@/lib/i18n";

import { getTextLanguage } from "@/lib/locales";
import { hasStoreAccent } from "@/lib/store-branding";
import {
  blogPath,
  type CatalogProduct,
  getStorePosts,
  type Storefront,
} from "@/lib/storefront";

import { PostCard } from "./blog/post-card";
import { CollectionNav } from "./collection-nav";
import {
  getCatalogItems,
  getProductCountLabel,
  getSortLabels,
} from "./product-grid";
import {
  StoreCatalog,
  StoreCatalogFallback,
  type StoreCatalogItem,
  type StoreSortLabels,
} from "./store-catalog";

type AnnouncementSection = Extract<
  StorefrontHomeSection,
  { kind: "announcement_bar" }
>;
type CoverSectionData = Extract<StorefrontHomeSection, { kind: "cover" }>;
type FeaturedSectionData = Extract<
  StorefrontHomeSection,
  { kind: "featured_products" }
>;
type ProductGridSectionData = Extract<
  StorefrontHomeSection,
  { kind: "product_grid" }
>;
type ImageWithTextSectionData = Extract<
  StorefrontHomeSection,
  { kind: "image_with_text" }
>;
type RichTextSectionData = Extract<
  StorefrontHomeSection,
  { kind: "rich_text" }
>;
type LatestPostsSectionData = Extract<
  StorefrontHomeSection,
  { kind: "latest_posts" }
>;

interface SectionLinkProps {
  storefront: Storefront;
  href: string;
  className?: string;
  children: React.ReactNode;
}

function SectionLink({
  storefront,
  href,
  className,
  children,
}: SectionLinkProps) {
  if (href.startsWith("/")) {
    return (
      <Link href={storefront.href(href)} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} target="_blank" rel="noreferrer" className={className}>
      {children}
    </a>
  );
}

function splitParagraphs(text: string) {
  return text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

export function AnnouncementBarSection({
  storefront,
  section,
  label,
}: {
  storefront: Storefront;
  section: AnnouncementSection;
  label: string;
}) {
  if (!section.text) return null;
  const language = getTextLanguage(section.text.locale, storefront.locale);

  return (
    <div
      role="region"
      aria-label={label}
      className="flex min-h-9 w-full items-center justify-center bg-[oklch(0.145_0_0)] px-4 py-2 text-center text-xs/4.5 font-medium text-[oklch(0.985_0_0)] md:text-[13px]/5 dark:bg-[oklch(0.985_0_0)] dark:text-[oklch(0.141_0.004_285.823)]"
    >
      {section.link ? (
        <SectionLink
          storefront={storefront}
          href={section.link}
          className="rounded-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
        >
          <span {...language} className="wrap-anywhere">
            {section.text.value}
          </span>
        </SectionLink>
      ) : (
        <p {...language} className="wrap-anywhere">
          {section.text.value}
        </p>
      )}
    </div>
  );
}

export function CoverSection({
  storefront,
  section,
  headingLevel,
  isPrimary,
}: {
  storefront: Storefront;
  section: CoverSectionData;
  headingLevel: 1 | 2;
  isPrimary: boolean;
}) {
  const { store } = storefront;
  const Heading = headingLevel === 1 ? "h1" : "h2";
  const headline = section.heading?.value || store.name;
  const headlineLanguage = section.heading
    ? getTextLanguage(section.heading.locale, storefront.locale)
    : undefined;
  const tagline = section.body?.value ?? store.description?.trim() ?? null;
  const taglineLanguage = section.body
    ? getTextLanguage(section.body.locale, storefront.locale)
    : undefined;
  const hasPhotoCover =
    section.background === "photo" && Boolean(section.imageUrl);

  return (
    <section
      className={cn(
        "relative overflow-hidden",
        hasPhotoCover
          ? "bg-(--s-tile) text-white"
          : "border-b border-(--s-cover-line) bg-(--s-cover-bg) text-(--s-cover-fg)",
      )}
    >
      {hasPhotoCover && section.imageUrl ? (
        <>
          <Image
            src={section.imageUrl}
            alt=""
            fill
            preload={isPrimary}
            sizes="100vw"
            className="object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-linear-to-t from-black/75 via-black/40 to-black/20"
          />
        </>
      ) : null}

      <div
        className={cn(
          "relative mx-auto flex max-w-360 items-center px-5 md:px-6 lg:px-12",
          hasPhotoCover
            ? "min-h-55 py-8 md:min-h-65 md:py-14 lg:py-16"
            : "py-6 md:py-8",
        )}
      >
        <div className="relative z-10 flex max-w-190 min-w-0 flex-col gap-3 md:gap-3.5 rtl:md:gap-3">
          <Heading
            {...headlineLanguage}
            className="s-heading text-[34px]/9.5 text-balance wrap-anywhere md:text-[52px]/14 rtl:md:text-[44px]/15"
          >
            {headline}
          </Heading>
          {tagline ? (
            <p
              {...taglineLanguage}
              className={cn(
                "text-[15px]/5.5 text-pretty wrap-anywhere md:text-[17px]/6.5 rtl:md:leading-7",
                hasPhotoCover ? "text-white/90" : "text-(--s-cover-body)",
              )}
            >
              {tagline}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export function FeaturedProductsSection({
  storefront,
  section,
  products,
  t,
  headingLevel,
}: {
  storefront: Storefront;
  section: FeaturedSectionData;
  products: CatalogProduct[];
  t: Translator;
  headingLevel: 1 | 2;
}) {
  if (products.length === 0) return null;

  const Heading = headingLevel === 1 ? "h1" : "h2";
  const headingId = `section-heading-${section.id}`;
  const heading = section.heading?.value || t("store.featuredTitle");
  const headingLanguage = section.heading
    ? getTextLanguage(section.heading.locale, storefront.locale)
    : undefined;
  const countLabel = getProductCountLabel(t, products.length);
  const items = getCatalogItems(storefront, products, t);

  return (
    <section
      aria-labelledby={headingId}
      className="mx-auto flex w-full max-w-360 flex-col gap-5 px-4 pt-8 pb-12 md:gap-6 md:px-6 md:pt-14 md:pb-18 lg:px-12"
    >
      <div className="flex flex-col md:flex-row md:items-baseline md:gap-3">
        <Heading
          id={headingId}
          {...headingLanguage}
          className="s-heading text-[22px]/7 text-(--s-foreground) md:text-[32px]/10 rtl:md:text-[30px]/11"
        >
          {heading}
        </Heading>
        <span className="text-[13px]/5 text-(--s-soft) tabular-nums md:text-sm/5">
          {countLabel}
        </span>
      </div>

      <ul className="grid grid-cols-2 gap-x-3 gap-y-7 md:grid-cols-3 md:gap-x-6 md:gap-y-10 lg:grid-cols-4">
        {items.map((item) => (
          <Fragment key={item.id}>{item.node}</Fragment>
        ))}
      </ul>
    </section>
  );
}

interface LatestPostsSectionProps {
  storefront: Storefront;
  section: LatestPostsSectionData;
  t: Translator;
}

export function LatestPostsSection(props: LatestPostsSectionProps) {
  return (
    <Suspense>
      <LatestPosts {...props} />
    </Suspense>
  );
}

async function LatestPosts({
  storefront,
  section,
  t,
}: LatestPostsSectionProps) {
  const allPosts = await getStorePosts(storefront.store, storefront.locale);
  const posts = allPosts.slice(0, section.count);
  if (posts.length === 0) return null;

  const headingId = `section-heading-${section.id}`;
  const heading = section.heading?.value || t("store.latestPosts");
  const headingLanguage = section.heading
    ? getTextLanguage(section.heading.locale, storefront.locale)
    : undefined;

  return (
    <section
      aria-labelledby={headingId}
      className="mx-auto flex w-full max-w-360 flex-col gap-5 px-4 pt-8 pb-12 md:gap-6 md:px-6 md:pt-14 md:pb-18 lg:px-12"
    >
      <div className="flex items-baseline justify-between gap-4">
        <h2
          id={headingId}
          {...headingLanguage}
          className="s-heading text-[22px]/7 wrap-anywhere text-(--s-foreground) md:text-[32px]/10 rtl:md:text-[30px]/11"
        >
          {heading}
        </h2>
        <Link
          href={storefront.href(blogPath)}
          className="s-ui shrink-0 rounded-(--s-radius-badge) text-sm/5 font-medium text-(--s-foreground) underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
        >
          {t("store.blogViewAll")}
        </Link>
      </div>

      <ul
        className={cn(
          "grid gap-x-6 gap-y-10 md:grid-cols-2 md:gap-y-12",
          posts.length === 2
            ? "lg:grid-cols-2"
            : posts.length === 4
              ? "lg:grid-cols-4"
              : "lg:grid-cols-3",
        )}
      >
        {posts.map((post) => (
          <PostCard
            key={post.id}
            storefront={storefront}
            post={post}
            t={t}
            headingLevel={3}
          />
        ))}
      </ul>
    </section>
  );
}

export function ProductGridSection({
  storefront,
  section,
  collections,
  catalogItems,
  productCountLabel,
  sortLabels,
  t,
  headingLevel,
  showCollectionNav,
  headingId,
}: {
  storefront: Storefront;
  section: ProductGridSectionData;
  collections: { id: string; name: string; locale: string; slug: string }[];
  catalogItems: StoreCatalogItem[];
  productCountLabel: string;
  sortLabels: StoreSortLabels;
  t: Translator;
  headingLevel: 1 | 2;
  showCollectionNav: boolean;
  headingId: string;
}) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  const heading = section.heading?.value || t("store.catalogTitle");
  const headingLanguage = section.heading
    ? getTextLanguage(section.heading.locale, storefront.locale)
    : undefined;

  return (
    <section
      aria-labelledby={headingId}
      className="mx-auto flex w-full max-w-360 flex-1 flex-col gap-6 px-4 pt-8 pb-12 md:gap-10 md:px-6 md:pt-14 md:pb-18 lg:px-12"
    >
      {showCollectionNav ? (
        <CollectionNav
          storefront={storefront}
          collections={collections}
          currentId=""
          label={t("store.collections")}
          allLabel={t("store.allProducts")}
        />
      ) : null}

      {catalogItems.length > 0 ? (
        <Suspense
          fallback={
            <StoreCatalogFallback
              heading={heading}
              headingId={headingId}
              headingLevel={headingLevel}
              headingLanguage={headingLanguage}
              countLabel={productCountLabel}
              items={catalogItems}
              sortLabels={sortLabels}
            />
          }
        >
          <StoreCatalog
            heading={heading}
            headingId={headingId}
            headingLevel={headingLevel}
            headingLanguage={headingLanguage}
            countLabel={productCountLabel}
            items={catalogItems}
            sortLabels={sortLabels}
          />
        </Suspense>
      ) : (
        <div className="flex flex-col gap-5 md:gap-8">
          <Heading
            id={headingId}
            {...headingLanguage}
            className="s-heading text-[22px]/7 text-(--s-foreground) md:text-[32px]/10 rtl:md:text-[30px]/11"
          >
            {heading}
          </Heading>
          <p className="rounded-(--s-radius-tile) border border-dashed border-(--s-line) p-8 text-sm/5 text-(--s-soft)">
            {t("store.empty")}
          </p>
        </div>
      )}
    </section>
  );
}

export function ImageWithTextSection({
  storefront,
  section,
  headingLevel,
}: {
  storefront: Storefront;
  section: ImageWithTextSectionData;
  headingLevel: 1 | 2;
}) {
  const hasButton = Boolean(section.buttonLabel && section.link);
  if (!section.imageUrl && !section.heading && !section.body && !hasButton) {
    return null;
  }

  const Heading = headingLevel === 1 ? "h1" : "h2";
  const headingId = section.heading
    ? `section-heading-${section.id}`
    : undefined;
  const headingLanguage = section.heading
    ? getTextLanguage(section.heading.locale, storefront.locale)
    : undefined;
  const bodyLanguage = section.body
    ? getTextLanguage(section.body.locale, storefront.locale)
    : undefined;
  const buttonLanguage = section.buttonLabel
    ? getTextLanguage(section.buttonLabel.locale, storefront.locale)
    : undefined;
  const paragraphs = section.body ? splitParagraphs(section.body.value) : [];
  const usesAccent = hasStoreAccent(storefront.store.accentColor);

  return (
    <section
      aria-labelledby={headingId}
      className="mx-auto w-full max-w-360 px-4 pt-2 pb-12 md:px-6 md:pt-6 md:pb-18 lg:px-12"
    >
      <div
        className={cn(
          "flex flex-col gap-4 md:items-center md:gap-10 lg:gap-14",
          section.layout === "image_right"
            ? "md:flex-row-reverse"
            : "md:flex-row",
        )}
      >
        {section.imageUrl ? (
          <div className="relative h-75 w-full overflow-hidden rounded-(--s-radius-tile) bg-(--s-tile) shadow-(--s-tile-shadow-phone) md:h-115 md:w-1/2 md:max-w-155 md:shrink-0 md:shadow-(--s-tile-shadow)">
            <Image
              src={section.imageUrl}
              alt=""
              fill
              sizes="(min-width: 1024px) 620px, (min-width: 768px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col gap-4 md:max-w-130">
          {section.heading ? (
            <Heading
              id={headingId}
              {...headingLanguage}
              className="s-heading text-[26px]/8 text-balance wrap-anywhere text-(--s-foreground) md:text-[36px]/11"
            >
              {section.heading.value}
            </Heading>
          ) : null}

          {paragraphs.length > 0 ? (
            <div
              {...bodyLanguage}
              className="flex flex-col gap-3 text-[15px]/6 text-pretty wrap-anywhere text-(--s-body) md:text-[17px]/7"
            >
              {paragraphs.map((paragraph, index) => (
                <p key={`${section.id}-p-${index}`}>{paragraph}</p>
              ))}
            </div>
          ) : null}

          {hasButton && section.buttonLabel && section.link ? (
            <SectionLink
              storefront={storefront}
              href={section.link}
              className={cn(
                "s-ui inline-flex h-10 items-center justify-center self-start rounded-(--s-radius-button) px-4.5 text-[15px]/10 font-medium transition-colors focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--s-background) focus-visible:outline-none",
                usesAccent
                  ? "bg-(--store-accent) text-(--store-accent-foreground) shadow-(--s-accent-edge) hover:bg-(--store-accent-hover)"
                  : "bg-(--s-action) text-(--s-action-foreground) hover:bg-(--s-action-hover)",
              )}
            >
              <span {...buttonLanguage}>{section.buttonLabel.value}</span>
            </SectionLink>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export function RichTextSection({
  storefront,
  section,
  headingLevel,
}: {
  storefront: Storefront;
  section: RichTextSectionData;
  headingLevel: 1 | 2;
}) {
  if (!section.heading && !section.body) return null;

  const Heading = headingLevel === 1 ? "h1" : "h2";
  const headingId = section.heading
    ? `section-heading-${section.id}`
    : undefined;
  const headingLanguage = section.heading
    ? getTextLanguage(section.heading.locale, storefront.locale)
    : undefined;
  const bodyLanguage = section.body
    ? getTextLanguage(section.body.locale, storefront.locale)
    : undefined;
  const paragraphs = section.body ? splitParagraphs(section.body.value) : [];

  return (
    <section
      aria-labelledby={headingId}
      className="mx-auto w-full max-w-360 px-4 py-8 md:px-6 md:py-14 lg:px-12"
    >
      <div className="flex max-w-180 flex-col gap-4">
        {section.heading ? (
          <Heading
            id={headingId}
            {...headingLanguage}
            className="s-heading text-[22px]/7 text-balance wrap-anywhere text-(--s-foreground) md:text-[32px]/10 rtl:md:text-[30px]/11"
          >
            {section.heading.value}
          </Heading>
        ) : null}

        {paragraphs.length > 0 ? (
          <div
            {...bodyLanguage}
            className="flex flex-col gap-4 text-[15px]/6.5 text-pretty wrap-anywhere text-(--s-body) md:text-[17px]/7.5"
          >
            {paragraphs.map((paragraph, index) => (
              <p key={`${section.id}-p-${index}`}>{paragraph}</p>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function getHomeSortLabels(t: Translator) {
  return getSortLabels(t);
}
