import type { Metadata } from "next";

import { Main } from "@skateshop/ui/components/main";
import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";

import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { getTranslator } from "@/lib/i18n";
import { getTextLanguage } from "@/lib/locales";
import { richTextToPlainText, sanitizeRichText } from "@/lib/rich-text";
import { getStorePageBySlug, mapLocalePaths, pagePath } from "@/lib/storefront";
import { decodeSegment } from "@/lib/tenancy";
import { getUploadImageOrigin } from "@/lib/upload-origin";

type StoreCustomPageProps = PageProps<"/s/[slug]/[locale]/pages/[page]">;

async function loadPage(params: StoreCustomPageProps["params"]) {
  const { page } = await params;
  const pageSlug = decodeSegment(page);
  const storefront = await getCurrentStorefront();
  if (!storefront) notFound();

  const storePage = await getStorePageBySlug(
    storefront.store,
    storefront.locale,
    pageSlug,
  );
  if (!storePage) notFound();

  const localePaths = Object.fromEntries(
    storefront.locales.flatMap((alternateLocale) => {
      const alternateSlug = storePage.slugs[alternateLocale];
      return alternateSlug ? [[alternateLocale, pagePath(alternateSlug)]] : [];
    }),
  );

  return {
    storefront,
    page: storePage,
    localePaths,
    requestedSlug: pageSlug,
  };
}

export async function generateMetadata({
  params,
}: StoreCustomPageProps): Promise<Metadata> {
  const { storefront, page, localePaths } = await loadPage(params);
  const description = richTextToPlainText(page.body) || undefined;

  return {
    title: page.title,
    description,
    alternates: getAlternates(
      mapLocalePaths(localePaths, storefront.canonicalHref),
      storefront.locale,
      storefront.store.defaultLocale,
    ),
    openGraph: {
      siteName: storefront.store.name,
      title: page.title,
      description,
      type: "website",
    },
  };
}

export const instant = false;

const placeholderPageSlug = "_placeholder";

export function generateStaticParams() {
  return [{ page: placeholderPageSlug }];
}

export default async function StoreCustomPage({
  params,
}: StoreCustomPageProps) {
  const { storefront, page, localePaths, requestedSlug } =
    await loadPage(params);
  const canonical = storefront.href(pagePath(page.slug));
  if (storefront.isDefaultLocalePrefixed) redirect(canonical);
  if (requestedSlug !== page.slug) permanentRedirect(canonical);

  const t = getTranslator(storefront.locale);
  const alternates = mapLocalePaths(localePaths, storefront.href);
  const sanitizedBody = sanitizeRichText(page.body, {
    resolveHref: (path) => storefront.href(path),
    imageOrigin: getUploadImageOrigin(),
  });

  return (
    <>
      <StoreHeader storefront={storefront} alternates={alternates} />
      <Main
        id={MAIN_CONTENT_ID}
        className="flex flex-1 flex-col bg-(--s-background)"
      >
        <article className="mx-auto flex w-full max-w-170 flex-col gap-4 px-4 pt-8 pb-14 md:gap-5 md:px-0 md:pt-18 md:pb-24">
          <nav
            aria-label={t("store.breadcrumb")}
            className="s-ui flex flex-wrap items-center gap-1.5 text-[13px]/5 text-(--s-soft)"
          >
            <Link
              href={storefront.href()}
              className="rounded-(--s-radius-badge) transition-colors hover:text-(--s-foreground) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
            >
              {storefront.store.name}
            </Link>
            <span aria-hidden="true">/</span>
            <span {...getTextLanguage(page.locale, storefront.locale)}>
              {page.title}
            </span>
          </nav>

          <h1
            {...getTextLanguage(page.locale, storefront.locale)}
            className="s-heading text-[32px]/10 tracking-[-0.03em] text-balance text-(--s-foreground) md:text-[44px]/13"
          >
            {page.title}
          </h1>

          {sanitizedBody ? (
            <div
              {...getTextLanguage(page.bodyLocale, storefront.locale)}
              className="s-prose"
              dangerouslySetInnerHTML={{ __html: sanitizedBody }}
            />
          ) : null}
        </article>
      </Main>
    </>
  );
}
