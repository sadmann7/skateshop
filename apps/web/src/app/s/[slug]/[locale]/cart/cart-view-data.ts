import type { ComponentProps } from "react";

import { listShippingRates } from "@skateshop/db/shipping";

import type { Storefront } from "@/lib/storefront";

import { getCartCount, loadCart } from "@/lib/cart-cookie";
import { getDiscountCodeError } from "@/lib/cart-discount";
import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import {
  formatCountries,
  getShippingCountries,
  getShippingNote,
} from "@/lib/shipping";
import { hasStoreAccent } from "@/lib/store-branding";
import {
  getLiveCanAcceptPayments,
  getLiveCartDiscountCode,
  getLiveHasCartReminders,
  getLiveHasDiscountCodes,
  productPath,
} from "@/lib/storefront";

import type { CartView } from "./cart-view";

const lowStock = 5;

export type CartViewData = Omit<
  ComponentProps<typeof CartView>,
  "variant" | "onNavigate" | "footer"
>;

export async function getCartViewData(
  storefront: Storefront,
  locale: string,
): Promise<CartViewData> {
  const { store } = storefront;
  const t = getTranslator(storefront.locale);
  const db = await getDb();
  const isEmpty = (await getCartCount(store.id)) === 0;
  const [
    { cart, lines },
    shippingRates,
    canAcceptPayments,
    hasReminders,
    hasDiscountCodes,
  ] = await Promise.all([
    loadCart(storefront),
    isEmpty ? [] : listShippingRates(db, store.id),
    isEmpty ? false : getLiveCanAcceptPayments(store.id),
    isEmpty ? false : getLiveHasCartReminders(store.id),
    isEmpty ? false : getLiveHasDiscountCodes(store.id),
  ]);
  const shippingNote = getShippingNote(shippingRates);
  const shippingCountries = getShippingCountries(store.country, shippingRates);
  const discountCode = cart.discountCodeId
    ? await getLiveCartDiscountCode(store.id, cart.discountCodeId)
    : undefined;
  const discountCodeError = discountCode
    ? getDiscountCodeError(discountCode, new Date())
    : null;
  const price = (amount: number) =>
    formatPrice(amount, store.currency, storefront.locale);

  return {
    slug: store.slug,
    locale,
    displayLocale: storefront.locale,
    currency: store.currency,
    storeHref: storefront.href(),
    hasAccent: hasStoreAccent(store.accentColor),
    canAcceptPayments,
    hasReminders,
    lineQuantityLimit: store.lineQuantityLimit,
    contact: { email: cart.email ?? "", wantsReminder: cart.wantsReminder },
    hasDiscountCodes: hasDiscountCodes || Boolean(discountCode),
    discount: !discountCode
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
          },
    lines: lines.map(({ variant, quantity }) => ({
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
    })),
    labels: {
      title: t("cart.title"),
      summary: t("cart.summary"),
      empty: t("cart.empty"),
      emptyHint: t("cart.emptyHint"),
      keepShopping: t("cart.keepShopping"),
      quantity: t("cart.quantity"),
      orderLimit: t("store.orderLimit", { count: store.lineQuantityLimit }),
      decrease: t("cart.decrease"),
      increase: t("cart.increase"),
      remove: t("cart.remove"),
      subtotal: t("cart.subtotal"),
      shipping: t(`cart.${shippingNote.key}`, {
        price: "amount" in shippingNote ? price(shippingNote.amount) : "",
      }),
      shipsTo:
        shippingCountries.length > 0
          ? t("store.shipsTo", {
              countries: formatCountries(shippingCountries, storefront.locale),
            })
          : t("store.pickupOnly"),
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
    },
    errors: {
      soldOut: t("cart.changed"),
      orderLimit: t("cart.orderLimitApplied", {
        count: store.lineQuantityLimit,
      }),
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
    },
  };
}
