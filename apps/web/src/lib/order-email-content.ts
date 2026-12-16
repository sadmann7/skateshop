import type { ClaimedOrderEmail } from "@skateshop/db/order-emails";

import { createTranslator } from "use-intl/core";

import type en from "../messages/en.json";

import { formatPrice } from "./format.ts";
import { getDirection, isLocale, type Locale } from "./locales.ts";
import {
  formatOrderNumber,
  getOrderStatusPath,
  orderReviewsAnchor,
} from "./orders.ts";
import {
  getStoreBrandInitial,
  resolveAccentContrast,
} from "./store-branding.ts";
import { getTaxBehavior } from "./tax.ts";
import { getStoreUrl } from "./tenancy.ts";

export type EmailMessages = Record<Locale, typeof en>;

const fallbackAccent = { background: "#0A0A0A", foreground: "#FFFFFF" };

export interface OrderEmailContent {
  locale: Locale;
  direction: "ltr" | "rtl";
  subject: string;
  preview: string;
  brand: {
    name: string;
    initial: string;
    logoUrl: string | null;
    accent: string;
    accentForeground: string;
  };
  heading: string;
  intro: string;
  orderLabel: string;
  tracking: { label: string; value: string } | null;
  itemsLabel: string;
  items: {
    name: string;
    variant: string | null;
    quantity: string;
    price: string;
    imageUrl: string | null;
  }[];
  totals: { label: string; value: string; isStrong?: boolean }[];
  shipTo: { label: string; lines: string[] } | null;
  action: { label: string; href: string };
  review: { prompt: string; label: string; href: string } | null;
  footer: string;
}

export function getEmailAccent(accentColor: string | null) {
  const contrast = accentColor ? resolveAccentContrast(accentColor) : null;
  if (!contrast?.isAccessible) return fallbackAccent;
  return { background: contrast.hex, foreground: contrast.foreground };
}

type ShippingAddressInput = ClaimedOrderEmail["order"]["shippingAddress"];

const cityFirstCountries = new Set(["us", "ca", "au", "nz", "gb", "ie", "ae"]);

function getCityLine(address: NonNullable<ShippingAddressInput>) {
  if (cityFirstCountries.has(address.country.toLowerCase())) {
    const cityState = [address.city, address.state].filter(Boolean).join(", ");
    return [cityState, address.postalCode].filter(Boolean).join(" ");
  }
  return [address.postalCode, address.city, address.state]
    .filter(Boolean)
    .join(" ");
}

function getAddressLines(
  address: ClaimedOrderEmail["order"]["shippingAddress"],
  locale: Locale,
) {
  if (!address) return null;
  let country = address.country;
  try {
    country =
      new Intl.DisplayNames([locale], { type: "region" }).of(
        address.country.toUpperCase(),
      ) ?? address.country;
  } catch {}
  return [
    address.name,
    address.line1,
    address.line2,
    getCityLine(address),
    country,
  ].filter((line): line is string => Boolean(line));
}

export function splitIsolates(text: string) {
  return text
    .split(/\u2068([^\u2069]*)\u2069/)
    .map((value, index) => ({ value, isIsolated: index % 2 === 1 }))
    .filter((part) => part.value !== "");
}

export function getOrderEmailLocale(locale: string, fallback: Locale = "en") {
  return isLocale(locale) ? locale : fallback;
}

export type OrderEmailKind = Exclude<
  ClaimedOrderEmail["kind"],
  "abandoned_cart" | "low_stock" | "gift_card"
>;

export function getOrderEmailContent(
  email: ClaimedOrderEmail & { kind: OrderEmailKind },
  options: {
    messages: EmailMessages;
    siteUrl: URL;
    rootDomain: string;
  },
): OrderEmailContent {
  const { order, store } = email;
  const locale = getOrderEmailLocale(email.recipient.locale);
  const t = createTranslator({
    locale,
    messages: options.messages[locale],
    namespace: "orderEmails",
  });
  const direction = getDirection(locale);
  // First-strong isolates keep Latin values such as "#1A2B3C4D" or "185 Berry St" in order inside right-to-left text.
  const isolate = (value: string) =>
    direction === "rtl" ? `\u2068${value}\u2069` : value;
  const price = (amount: number) =>
    isolate(formatPrice(amount, order.currency, locale));
  const storeName = isolate(store.name);
  const number = isolate(formatOrderNumber(order.id));
  const total = price(order.total);
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const accent = getEmailAccent(store.accentColor);
  const isOwner = email.kind === "new_order";

  const statusHref = new URL(
    getOrderStatusPath(order.statusToken),
    getStoreUrl(store, options.rootDomain, options.rootDomain),
  ).toString();
  const orderHref = new URL(
    `/dashboard/${store.slug}/orders/${order.id}`,
    options.siteUrl,
  ).toString();

  const totals: OrderEmailContent["totals"] = [];
  if (
    order.shippingTotal > 0 ||
    order.discountTotal > 0 ||
    order.giftCardTotal > 0 ||
    order.taxTotal > 0
  ) {
    totals.push({ label: t("subtotal"), value: price(order.subtotal) });
  }
  if (order.discountTotal > 0) {
    totals.push({
      label: order.discountCode
        ? `${t("discount")} · ${isolate(order.discountCode)}`
        : t("discount"),
      value: `−${price(order.discountTotal)}`,
    });
  }
  if (order.giftCardTotal > 0) {
    totals.push({
      label: order.giftCardLast4
        ? `${t("giftCardPayment")} · ${isolate(`•••• ${order.giftCardLast4}`)}`
        : t("giftCardPayment"),
      value: `−${price(order.giftCardTotal)}`,
    });
  }
  if (order.shippingTotal > 0) {
    totals.push({
      label: order.shippingRateName
        ? `${t("shipping")} · ${isolate(order.shippingRateName)}`
        : t("shipping"),
      value: price(order.shippingTotal),
    });
  }
  if (order.taxTotal > 0) {
    totals.push({
      label:
        getTaxBehavior(order.currency) === "inclusive"
          ? t("taxIncluded")
          : t("tax"),
      value: price(order.taxTotal),
    });
  }
  totals.push({ label: t("total"), value: total, isStrong: true });
  const refundedTotal = email.refundedTotal ?? order.refundedAmount;
  if (email.kind === "order_refunded" && refundedTotal > 0) {
    totals.push({
      label: t("refunded"),
      value: `−${price(refundedTotal)}`,
    });
  }

  const refundAmount = price(email.amount ?? refundedTotal);
  const copy = {
    new_order: {
      subject: t("newOrder.subject", { number, total }),
      heading: t("newOrder.heading"),
      intro: t("newOrder.intro", {
        buyer: isolate(
          order.shippingAddress?.name ??
            order.email ??
            t("newOrder.unknownBuyer"),
        ),
        total,
        count: itemCount,
      }),
    },
    order_confirmation: {
      subject: t("confirmation.subject", { store: storeName, number }),
      heading: t("confirmation.heading"),
      intro: t("confirmation.intro", { store: storeName }),
    },
    order_shipped: {
      subject: t("shipped.subject", { store: storeName, number }),
      heading: t("shipped.heading"),
      intro: t("shipped.intro", { store: storeName }),
    },
    order_refunded: {
      subject: t("refund.subject", {
        store: storeName,
        amount: refundAmount,
        number,
      }),
      heading: t("refund.heading", { amount: refundAmount }),
      intro:
        refundedTotal >= order.total
          ? t("refund.introFull", { store: storeName })
          : t("refund.intro", { store: storeName, amount: refundAmount }),
    },
  }[email.kind];

  const addressLines = getAddressLines(order.shippingAddress, locale);

  return {
    locale,
    direction,
    subject: copy.subject,
    preview: copy.intro.replace(/[\u2068\u2069]/g, ""),
    brand: {
      name: store.name,
      initial: getStoreBrandInitial(store),
      logoUrl: store.logo?.startsWith("https://") ? store.logo : null,
      accent: accent.background,
      accentForeground: accent.foreground,
    },
    heading: copy.heading,
    intro: copy.intro,
    orderLabel: t("orderNumber", { number }),
    tracking:
      email.kind === "order_shipped" && order.trackingNumber
        ? { label: t("tracking"), value: order.trackingNumber }
        : null,
    itemsLabel: t("items"),
    items: order.items.map((item) => ({
      name: isolate(item.productName),
      variant:
        item.variantName && item.variantName !== "Default"
          ? isolate(item.variantName)
          : null,
      quantity: t("quantity", { count: item.quantity }),
      price: price(item.unitPrice * item.quantity),
      imageUrl: item.image?.url.startsWith("https://") ? item.image.url : null,
    })),
    totals,
    shipTo:
      addressLines && email.kind !== "order_refunded"
        ? { label: t("shipTo"), lines: addressLines.map(isolate) }
        : null,
    action: isOwner
      ? { label: t("newOrder.action"), href: orderHref }
      : { label: t("viewOrder"), href: statusHref },
    review:
      email.kind === "order_shipped"
        ? {
            prompt: t("shipped.reviewPrompt"),
            label: t("shipped.reviewAction"),
            href: `${statusHref}#${orderReviewsAnchor}`,
          }
        : null,
    footer: isOwner
      ? t("newOrder.footer", { store: storeName })
      : t("buyerFooter", { store: storeName }),
  };
}
