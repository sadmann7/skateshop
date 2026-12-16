import type { ComponentProps } from "react";

import { getCheckoutStore } from "@skateshop/db/checkout";
import { maskGiftCardCode } from "@skateshop/db/gift-cards";
import { listShippingRates } from "@skateshop/db/shipping";

import type { Storefront } from "@/lib/storefront";

import { getCartCount, loadCart } from "@/lib/cart-cookie";
import { getDiscountCodeError, getGiftCardError } from "@/lib/cart-discount";
import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import {
  formatCountries,
  getShippingCountries,
  getShippingNote,
  sortDeliveryFirst,
} from "@/lib/shipping";
import { hasStoreAccent } from "@/lib/store-branding";
import {
  getLiveCanAcceptPayments,
  getLiveCartCodes,
  getLiveCartDiscountCode,
  getLiveCartGiftCard,
  getLiveHasCartReminders,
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
    cartCodes,
  ] = await Promise.all([
    loadCart(storefront),
    isEmpty ? [] : listShippingRates(db, store.id, storefront.locale),
    isEmpty ? false : getLiveCanAcceptPayments(store.id),
    isEmpty ? false : getLiveHasCartReminders(store.id),
    isEmpty
      ? { hasDiscountCodes: false, hasGiftCardCodes: false }
      : getLiveCartCodes(store.id),
  ]);
  const shippingNote = getShippingNote(shippingRates);
  const shippingCountries = getShippingCountries(store.country, shippingRates);
  const discountCode = cart.discountCodeId
    ? await getLiveCartDiscountCode(store.id, cart.discountCodeId)
    : undefined;
  const giftCard = cart.giftCardId
    ? await getLiveCartGiftCard(
        store.id,
        cart.giftCardId,
        cart.checkout?.orderId ?? null,
      )
    : undefined;
  const giftCardError = giftCard
    ? getGiftCardError(giftCard, store.currency)
    : null;
  const discountCodeError = discountCode
    ? getDiscountCodeError(discountCode, new Date())
    : null;
  const price = (amount: number) =>
    formatPrice(amount, store.currency, storefront.locale);
  const isTaxedBeforeGiftCard =
    giftCard && !giftCardError
      ? Boolean((await getCheckoutStore(db, store.id))?.isTaxEnabled)
      : false;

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
    hasDiscountCodes:
      cartCodes.hasDiscountCodes ||
      cartCodes.hasGiftCardCodes ||
      Boolean(discountCode) ||
      Boolean(giftCard),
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
    giftCard:
      !giftCard || giftCardError === "unknown"
        ? null
        : giftCardError
          ? {
              id: giftCard.id,
              code: maskGiftCardCode(giftCard.code),
              error: giftCardError,
            }
          : {
              id: giftCard.id,
              code: maskGiftCardCode(giftCard.code),
              balance: giftCard.balance,
            },
    addressStep: isTaxedBeforeGiftCard
      ? {
          rates: sortDeliveryFirst(shippingRates).map((rate) => ({
            id: rate.id,
            label: t("cart.shippingRate", {
              name: rate.name,
              price: price(rate.amount),
            }),
          })),
          labels: {
            heading: t("cart.addressHeading"),
            note: t("cart.addressNote"),
            name: t("cart.addressName"),
            line1: t("cart.addressLine1"),
            line2: t("cart.addressLine2"),
            city: t("cart.addressCity"),
            state: t("cart.addressState"),
            postalCode: t("cart.addressPostalCode"),
            rate: t("cart.addressRate"),
          },
        }
      : null,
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
      discountCode: t(
        cartCodes.hasGiftCardCodes || giftCard
          ? "cart.discountOrGiftCardCode"
          : "cart.discountCode",
      ),
      applyCode: t("cart.applyCode"),
      discount: t("cart.discount"),
      total: t(isTaxedBeforeGiftCard ? "cart.totalBeforeTax" : "cart.total"),
      discountApplied: t("cart.discountApplied", {
        code: discountCode?.code ?? "",
      }),
      giftCard: t("cart.giftCard"),
      giftCardNote: isTaxedBeforeGiftCard
        ? t("cart.giftCardNoteTax")
        : t("cart.giftCardNote", { amount: "{amount}" }),
      giftCardNoteSpent: t(
        isTaxedBeforeGiftCard
          ? "cart.giftCardNoteTax"
          : "cart.giftCardNoteSpent",
      ),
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
      giftCardEmpty: t("cart.giftCardEmpty"),
      giftCardDisabled: t("cart.giftCardDisabled"),
      giftCardChanged: t("cart.giftCardChanged"),
      addressRequired: t("cart.addressRequired"),
      addressInvalid: t("cart.addressInvalid"),
      discountBusy: t("cart.discountBusy"),
      network: t("cart.network"),
    },
  };
}
