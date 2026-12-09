import type { Metadata } from "next";

import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { Suspense } from "react";

import type { Storefront } from "@/lib/storefront";

import { StoreHeader } from "@/components/store-header";
import { readCart, releaseCartCheckout } from "@/lib/cart-cookie";
import { getTranslator } from "@/lib/i18n";
import { getStorefront, mapLocalePaths } from "@/lib/storefront";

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
      <Suspense
        fallback={
          <main
            id={MAIN_CONTENT_ID}
            aria-busy="true"
            className="mx-auto grid w-full max-w-360 items-start gap-4 bg-(--s-background) px-4 pt-6 pb-8 md:px-6 lg:grid-cols-[minmax(0,1fr)_23.75rem] lg:gap-x-16 lg:px-12 lg:pt-14 lg:pb-24"
          >
            <div className="flex flex-col gap-4 lg:gap-6">
              <h1 className="s-heading text-[28px]/8.5 text-(--s-foreground) lg:text-[32px]/10">
                {t("cart.title")}
              </h1>
              <div className="h-60 rounded-(--s-radius-tile) bg-(--s-tile) motion-safe:animate-pulse" />
            </div>
            <div className="h-52 rounded-(--s-radius-tile) bg-(--s-tile) motion-safe:animate-pulse" />
          </main>
        }
      >
        <CartContent
          storefront={storefront}
          locale={locale}
          searchParams={searchParams}
        />
      </Suspense>
    </>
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
