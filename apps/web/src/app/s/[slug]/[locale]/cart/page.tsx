import type { Metadata } from "next";

import { listShippingRates } from "@skateshop/db/shipping";
import { notFound, permanentRedirect, redirect } from "next/navigation";

import { StoreHeader } from "@/components/store-header";
import { loadCart, readCart, releaseCartCheckout } from "@/lib/cart-cookie";
import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { getStorefront, mapLocalePaths, productPath } from "@/lib/storefront";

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
  const { checkout } = await searchParams;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) notFound();
  if (storefront.isDefaultLocalePrefixed) {
    permanentRedirect(storefront.href("/cart"));
  }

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
  const [{ lines }, shippingRates] = await Promise.all([
    loadCart(storefront),
    listShippingRates(getDb(), store.id),
  ]);
  const [cheapestRate] = shippingRates;
  const alternates = mapLocalePaths(
    Object.fromEntries(storefront.locales.map((code) => [code, "/cart"])),
    storefront.href,
  );

  return (
    <>
      <StoreHeader storefront={storefront} alternates={alternates} />
      <CartView
        slug={store.slug}
        locale={locale}
        displayLocale={storefront.locale}
        currency={store.currency}
        storeHref={storefront.href()}
        canAcceptPayments={store.canAcceptPayments}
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
                  price: formatPrice(
                    cheapestRate.amount,
                    store.currency,
                    storefront.locale,
                  ),
                }),
          checkout: t("cart.checkout"),
          secure: t("cart.secure"),
        }}
        errors={{
          soldOut: t("cart.changed"),
          empty: t("cart.emptyError"),
          unavailable: t("checkout.unavailable"),
          failed: t("checkout.failed"),
        }}
      />
    </>
  );
}
