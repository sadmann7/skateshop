import type { Metadata } from "next";

import { listShippingRates } from "@skateshop/db/shipping";
import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { Suspense } from "react";

import type { Storefront } from "@/lib/storefront";

import { StoreHeader } from "@/components/store-header";
import { loadCart, readCart, releaseCartCheckout } from "@/lib/cart-cookie";
import { getDiscountCodeError } from "@/lib/cart-discount";
import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { hasStoreAccent } from "@/lib/store-branding";
import {
  getLiveCanAcceptPayments,
  getLiveCartDiscountCode,
  getLiveHasCartReminders,
  getLiveHasDiscountCodes,
  getStorefront,
  mapLocalePaths,
  productPath,
} from "@/lib/storefront";

import { CartView } from "./cart-view";

const lowStock = 5;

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
      <StoreHeader storefront={storefront} alternates={alternates} />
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
  const t = getTranslator(storefront.locale);
  const db = await getDb();
  const [
    { cart, lines },
    shippingRates,
    canAcceptPayments,
    hasReminders,
    hasDiscountCodes,
  ] = await Promise.all([
    loadCart(storefront),
    listShippingRates(db, store.id),
    getLiveCanAcceptPayments(store.id),
    getLiveHasCartReminders(store.id),
    getLiveHasDiscountCodes(store.id),
  ]);
  const [cheapestRate] = shippingRates;
  const discountCode = cart.discountCodeId
    ? await getLiveCartDiscountCode(store.id, cart.discountCodeId)
    : undefined;
  const discountCodeError = discountCode
    ? getDiscountCodeError(discountCode, new Date())
    : null;
  const price = (amount: number) =>
    formatPrice(amount, store.currency, storefront.locale);

  return (
    <CartView
      slug={store.slug}
      locale={locale}
      displayLocale={storefront.locale}
      currency={store.currency}
      storeHref={storefront.href()}
      hasAccent={hasStoreAccent(store.accentColor)}
      canAcceptPayments={canAcceptPayments}
      hasReminders={hasReminders}
      contact={{ email: cart.email ?? "", wantsReminder: cart.wantsReminder }}
      hasDiscountCodes={hasDiscountCodes || Boolean(discountCode)}
      discount={
        !discountCode
          ? null
          : discountCodeError
            ? {
                id: discountCode.id,
                code: discountCode.code,
                error: discountCodeError,
              }
            : {
                id: discountCode.id,
                code: discountCode.code,
                terms: {
                  code: discountCode.code,
                  kind: discountCode.kind,
                  percentOff: discountCode.percentOff,
                  amountOff: discountCode.amountOff,
                  minimumAmount: discountCode.minimumAmount,
                },
              }
      }
      lines={lines.map(({ variant, quantity }) => ({
        variantId: variant.id,
        productName: variant.productName,
        variantName: variant.variantName,
        href: storefront.href(productPath(variant.productSlug)),
        image: variant.image,
        unitPrice: variant.price,
        available: variant.inventory,
        stockNote:
          variant.inventory === 0
            ? t("cart.soldOut")
            : variant.inventory <= lowStock
              ? t("cart.onlyLeft", { count: variant.inventory })
              : null,
        quantity,
      }))}
      labels={{
        title: t("cart.title"),
        summary: t("cart.summary"),
        empty: t("cart.empty"),
        keepShopping: t("cart.keepShopping"),
        quantity: t("cart.quantity"),
        decrease: t("cart.decrease"),
        increase: t("cart.increase"),
        remove: t("cart.remove"),
        subtotal: t("cart.subtotal"),
        shipping: !cheapestRate
          ? t("cart.shippingFree")
          : cheapestRate.amount === 0
            ? t("cart.shippingFreeOption")
            : t("cart.shippingFrom", {
                price: price(cheapestRate.amount),
              }),
        checkout: t("cart.checkout"),
        secure: t("cart.secure"),
        email: t("cart.email"),
        emailHint: t("cart.emailHint"),
        reminder: t("cart.reminder"),
        discountCode: t("cart.discountCode"),
        applyCode: t("cart.applyCode"),
        discount: t("cart.discount"),
        total: t("cart.total"),
        discountApplied: t("cart.discountApplied", {
          code: discountCode?.code ?? "",
        }),
      }}
      errors={{
        soldOut: t("cart.changed"),
        empty: t("cart.emptyError"),
        unavailable: t("checkout.unavailable"),
        demo: t("demo.checkoutBlocked"),
        busy: t("checkout.busy"),
        failed: t("checkout.failed"),
        emailRequired: t("cart.emailRequired"),
        emailInvalid: t("cart.emailInvalid"),
        discountUnknown: t("cart.discountUnknown"),
        discountExpired: t("cart.discountExpired"),
        discountUsedUp: t("cart.discountUsedUp"),
        discountMinimum: t("cart.discountMinimum", {
          amount: price(discountCode?.minimumAmount ?? 0),
        }),
        discountBusy: t("cart.discountBusy"),
        network: t("cart.network"),
      }}
    />
  );
}
