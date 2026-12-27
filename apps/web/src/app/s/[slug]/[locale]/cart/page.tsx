import type { Metadata } from "next";

import { Main } from "@skateshop/ui/components/main";
import { Skeleton } from "@skateshop/ui/components/skeleton";
import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { Suspense } from "react";

import type { Storefront } from "@/lib/storefront";

import { StoreHeader } from "@/components/store-header";
import { readCart, releaseCartCheckout } from "@/lib/cart-cookie";
import { getTranslator } from "@/lib/i18n";
import { getStorefront, mapLocalePaths } from "@/lib/storefront";

import { cartLayout } from "./cart-layout";
import { CartView } from "./cart-view";
import { getCartViewData } from "./cart-view-data";

type CartPageProps = PageProps<"/s/[slug]/[locale]/cart">;

export async function generateMetadata({
  params,
}: CartPageProps): Promise<Metadata> {
  const { slug, locale } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) return {};

  const t = getTranslator(storefront.locale);
  return { title: t("cart.title"), robots: { index: false } };
}

export default async function CartPage({
  params,
  searchParams,
}: CartPageProps) {
  const { slug, locale } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) notFound();
  if (storefront.isDefaultLocalePrefixed) {
    permanentRedirect(storefront.href("/cart"));
  }

  const t = getTranslator(storefront.locale);
  const alternates = mapLocalePaths(
    Object.fromEntries(storefront.locales.map((code) => [code, "/cart"])),
    storefront.href,
  );

  return (
    <>
      <StoreHeader
        storefront={storefront}
        alternates={alternates}
        hasCartSheet={false}
      />
      <Suspense fallback={<CartPageSkeleton title={t("cart.title")} />}>
        <CartContent
          storefront={storefront}
          locale={locale}
          searchParams={searchParams}
        />
      </Suspense>
    </>
  );
}

function CartPageSkeleton({ title }: { title: string }) {
  return (
    <Main id={MAIN_CONTENT_ID} aria-busy="true" className={cartLayout.pageMain}>
      <div className={cartLayout.pageItemsColumn}>
        <h1 className={cartLayout.pageHeading}>{title}</h1>
        <ul aria-hidden="true" className={cartLayout.pageList}>
          {[0, 1].map((index) => (
            <li key={index} className={cartLayout.pageLine}>
              <Skeleton className={cartLayout.pageThumb} />
              <div className="flex min-w-0 flex-1 flex-col gap-2.5 lg:flex-row lg:items-start lg:gap-5">
                <div className="flex min-w-0 flex-1 items-start justify-between gap-2 lg:block">
                  <div className="flex min-w-0 flex-col gap-0.5 lg:gap-1">
                    <Skeleton className="h-5 w-32 rounded-(--s-radius-badge) lg:h-6 lg:w-36" />
                    <Skeleton className="h-4.5 w-16 rounded-(--s-radius-badge) lg:h-5" />
                  </div>
                  <Skeleton className="h-5 w-14 shrink-0 rounded-(--s-radius-badge) lg:hidden" />
                </div>
                <div className="flex items-center justify-between gap-3 lg:shrink-0 lg:gap-5">
                  <Skeleton className="h-8 w-21 rounded-(--s-radius-button) lg:h-9 lg:w-25" />
                  <Skeleton className="hidden h-6 w-24 shrink-0 rounded-(--s-radius-badge) lg:block rtl:w-27.5" />
                  <Skeleton className="h-5 w-12 rounded-(--s-radius-badge) lg:h-6" />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div aria-hidden="true" className={cartLayout.pageSummaryPanel}>
        <Skeleton className="h-5 w-24 rounded-(--s-radius-badge) lg:h-7" />
        <div className="flex items-baseline justify-between gap-4">
          <Skeleton className="h-5 w-16 rounded-(--s-radius-badge) lg:h-6" />
          <Skeleton className="h-5 w-16 rounded-(--s-radius-badge) lg:h-6" />
        </div>
        <div className="lg:border-b lg:border-(--s-line) lg:pb-2">
          <Skeleton className="h-13.5 w-48 rounded-(--s-radius-badge) lg:h-15" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-5 w-24 rounded-(--s-radius-badge)" />
          <div className="flex gap-2">
            <Skeleton className="h-11 flex-1 rounded-(--s-radius-button) lg:h-10" />
            <Skeleton className="h-11 w-18 shrink-0 rounded-(--s-radius-button) lg:h-10" />
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-5 w-12 rounded-(--s-radius-badge)" />
            <Skeleton className="h-11 w-full rounded-(--s-radius-button) lg:h-10" />
            <div className="flex flex-col gap-1 py-0.5">
              <Skeleton className="h-3 w-full rounded-(--s-radius-badge)" />
              <Skeleton className="h-3 w-3/5 rounded-(--s-radius-badge)" />
            </div>
          </div>
          <Skeleton className="h-12 w-full rounded-(--s-radius-button) lg:h-10" />
          <Skeleton className="h-4 w-52 rounded-(--s-radius-badge)" />
          <Skeleton className="h-4 w-48 rounded-(--s-radius-badge)" />
        </div>
      </div>
    </Main>
  );
}

interface CartContentProps extends Pick<CartPageProps, "searchParams"> {
  storefront: Storefront;
  locale: string;
}

async function CartContent({
  storefront,
  locale,
  searchParams,
}: CartContentProps) {
  const { checkout } = await searchParams;
  const { store } = storefront;
  if (checkout === "canceled") {
    const release = await releaseCartCheckout(
      store.id,
      await readCart(store.id),
    );
    if (release.status === "completed") {
      redirect(
        `${storefront.href("/checkout")}?session_id=${encodeURIComponent(release.sessionId)}`,
      );
    }
  }
  return (
    <CartView variant="page" {...await getCartViewData(storefront, locale)} />
  );
}
