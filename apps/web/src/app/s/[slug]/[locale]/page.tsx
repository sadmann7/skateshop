import type { StorefrontHomeSection } from "@skateshop/db/sections";
import type { Metadata } from "next";

import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { notFound, redirect } from "next/navigation";

import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { getTranslator } from "@/lib/i18n";
import {
  type CatalogProduct,
  getStoreCollections,
  getStoreFeaturedProducts,
  getStoreHomeSections,
  getStorePosts,
  getStoreProducts,
  mapLocalePaths,
  type Storefront,
  type StorefrontPost,
} from "@/lib/storefront";

import {
  AnnouncementBarSection,
  CoverSection,
  FeaturedProductsSection,
  getHomeSortLabels,
  ImageWithTextSection,
  LatestPostsSection,
  ProductGridSection,
  RichTextSection,
} from "./home-sections";
import { getCatalogItems, getProductCountLabel } from "./product-grid";

function getHomePaths(storefront: Storefront) {
  return Object.fromEntries(storefront.locales.map((locale) => [locale, ""]));
}

function splitLeadingAnnouncements(sections: StorefrontHomeSection[]) {
  const firstMainIndex = sections.findIndex(
    (section) => section.kind !== "announcement_bar",
  );
  if (firstMainIndex === -1) {
    return {
      leadingAnnouncements: sections as Extract<
        StorefrontHomeSection,
        { kind: "announcement_bar" }
      >[],
      mainSections: [] as StorefrontHomeSection[],
    };
  }
  return {
    leadingAnnouncements: sections.slice(0, firstMainIndex) as Extract<
      StorefrontHomeSection,
      { kind: "announcement_bar" }
    >[],
    mainSections: sections.slice(firstMainIndex),
  };
}

function pickPrimaryHeadingSectionId(
  sections: StorefrontHomeSection[],
  featuredBySection: Map<string, CatalogProduct[]>,
  hasPosts: boolean,
) {
  const cover = sections.find((section) => section.kind === "cover");
  if (cover) return cover.id;

  for (const section of sections) {
    if (section.kind === "product_grid") return section.id;
    if (
      section.kind === "featured_products" &&
      (featuredBySection.get(section.id)?.length ?? 0) > 0
    ) {
      return section.id;
    }
    if (
      (section.kind === "image_with_text" || section.kind === "rich_text") &&
      section.heading
    ) {
      return section.id;
    }
    if (section.kind === "latest_posts" && hasPosts) return section.id;
  }
  return null;
}

export async function generateMetadata(): Promise<Metadata> {
  const storefront = await getCurrentStorefront();
  if (!storefront) return {};

  return {
    alternates: getAlternates(
      mapLocalePaths(getHomePaths(storefront), storefront.canonicalHref),
      storefront.locale,
      storefront.store.defaultLocale,
    ),
  };
}

export default async function StorePage() {
  const storefront = await getCurrentStorefront();
  if (!storefront) notFound();
  if (storefront.isDefaultLocalePrefixed) redirect(storefront.href());

  const { store } = storefront;
  const t = getTranslator(storefront.locale);
  const sections = await getStoreHomeSections(store, storefront.locale);

  const hasProductGrid = sections.some(
    (section) => section.kind === "product_grid",
  );
  const featuredIds = [
    ...new Set(
      sections.flatMap((section) =>
        section.kind === "featured_products" ? section.productIds : [],
      ),
    ),
  ];

  const hasLatestPosts = sections.some(
    (section) => section.kind === "latest_posts",
  );
  const [allProducts, collections, pickedProducts, posts] = await Promise.all([
    hasProductGrid
      ? getStoreProducts(store, storefront.locale)
      : Promise.resolve([] as CatalogProduct[]),
    hasProductGrid
      ? getStoreCollections(store, storefront.locale)
      : Promise.resolve([]),
    !hasProductGrid && featuredIds.length > 0
      ? getStoreFeaturedProducts(store, storefront.locale, featuredIds)
      : Promise.resolve([] as CatalogProduct[]),
    hasLatestPosts
      ? getStorePosts(store, storefront.locale)
      : Promise.resolve([] as StorefrontPost[]),
  ]);

  const productPool = hasProductGrid ? allProducts : pickedProducts;
  const productById = new Map(
    productPool.map((product) => [product.id, product]),
  );
  const featuredBySection = new Map<string, CatalogProduct[]>();
  for (const section of sections) {
    if (section.kind !== "featured_products") continue;
    featuredBySection.set(
      section.id,
      section.productIds.flatMap((id) => {
        const product = productById.get(id);
        return product ? [product] : [];
      }),
    );
  }

  const alternates = mapLocalePaths(getHomePaths(storefront), storefront.href);
  const { leadingAnnouncements, mainSections } =
    splitLeadingAnnouncements(sections);
  const primaryHeadingSectionId = pickPrimaryHeadingSectionId(
    mainSections,
    featuredBySection,
    posts.length > 0,
  );
  const firstCoverId = mainSections.find(
    (section) => section.kind === "cover",
  )?.id;
  const firstGridId = mainSections.find(
    (section) => section.kind === "product_grid",
  )?.id;

  const productCountLabel = getProductCountLabel(t, allProducts.length);
  const sortLabels = getHomeSortLabels(t);
  const catalogItems = hasProductGrid
    ? getCatalogItems(storefront, allProducts, t)
    : [];

  return (
    <>
      {leadingAnnouncements.map((section) => (
        <AnnouncementBarSection
          key={section.id}
          storefront={storefront}
          section={section}
          label={t("store.announcementLabel")}
        />
      ))}
      <StoreHeader storefront={storefront} alternates={alternates} />
      <main
        id={MAIN_CONTENT_ID}
        className="flex flex-1 flex-col bg-(--s-background)"
      >
        {primaryHeadingSectionId === null ? (
          <h1 className="sr-only">{store.name}</h1>
        ) : null}

        {mainSections.map((section) => {
          const headingLevel = section.id === primaryHeadingSectionId ? 1 : 2;

          switch (section.kind) {
            case "announcement_bar":
              return (
                <AnnouncementBarSection
                  key={section.id}
                  storefront={storefront}
                  section={section}
                  label={t("store.announcementLabel")}
                />
              );
            case "cover":
              return (
                <CoverSection
                  key={section.id}
                  storefront={storefront}
                  section={section}
                  headingLevel={headingLevel}
                  isPrimary={section.id === firstCoverId}
                />
              );
            case "featured_products":
              return (
                <FeaturedProductsSection
                  key={section.id}
                  storefront={storefront}
                  section={section}
                  products={featuredBySection.get(section.id) ?? []}
                  t={t}
                  headingLevel={headingLevel}
                />
              );
            case "product_grid":
              return (
                <ProductGridSection
                  key={section.id}
                  storefront={storefront}
                  section={section}
                  collections={collections}
                  catalogItems={catalogItems}
                  productCountLabel={productCountLabel}
                  sortLabels={sortLabels}
                  t={t}
                  headingLevel={headingLevel}
                  showCollectionNav={section.id === firstGridId}
                  headingId={
                    section.id === firstGridId
                      ? "catalog-heading"
                      : `section-heading-${section.id}`
                  }
                />
              );
            case "image_with_text":
              return (
                <ImageWithTextSection
                  key={section.id}
                  storefront={storefront}
                  section={section}
                  headingLevel={headingLevel}
                />
              );
            case "rich_text":
              return (
                <RichTextSection
                  key={section.id}
                  storefront={storefront}
                  section={section}
                  headingLevel={headingLevel}
                />
              );
            case "latest_posts":
              return (
                <LatestPostsSection
                  key={section.id}
                  storefront={storefront}
                  section={section}
                  posts={posts.slice(0, section.count)}
                  t={t}
                  headingLevel={headingLevel}
                />
              );
          }
        })}
      </main>
    </>
  );
}
