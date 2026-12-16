import type { ClaimedOrderEmail } from "@skateshop/db/order-emails";

import { createTranslator } from "use-intl/core";

import { formatPrice } from "./format.ts";
import { getDirection } from "./locales.ts";
import {
  type EmailMessages,
  getEmailAccent,
  getOrderEmailLocale,
} from "./order-email-content.ts";
import { getStoreBrandInitial } from "./store-branding.ts";
import { getStoreUrl } from "./tenancy.ts";

export interface StoreAlertEmailContent {
  locale: ReturnType<typeof getOrderEmailLocale>;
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
  items: {
    name: string;
    variant: string | null;
    detail: string;
    imageUrl: string | null;
  }[];
  action: { label: string; href: string };
  footer: string;
  unsubscribe: { label: string; href: string } | null;
}

export interface LowStockItem {
  variantId: string;
  productName: string;
  variantName: string | null;
  inventory: number;
  threshold: number | null;
}

interface StoreAlertOptions {
  messages: EmailMessages;
  siteUrl: URL;
  rootDomain: string;
}

function getTools(email: ClaimedOrderEmail, options: StoreAlertOptions) {
  const locale = getOrderEmailLocale(email.recipient.locale);
  const direction: "ltr" | "rtl" = getDirection(locale);
  const t = createTranslator({
    locale,
    messages: options.messages[locale],
    namespace: "orderEmails",
  });
  // First-strong isolates keep Latin store and product names in order inside right-to-left text.
  const isolate = (value: string) =>
    direction === "rtl" ? `\u2068${value}\u2069` : value;
  const accent = getEmailAccent(email.store.accentColor);
  const brand = {
    name: email.store.name,
    initial: getStoreBrandInitial(email.store),
    logoUrl: email.store.logo?.startsWith("https://") ? email.store.logo : null,
    accent: accent.background,
    accentForeground: accent.foreground,
  };
  return { locale, direction, t, isolate, brand };
}

function getVariantLabel(name: string | null) {
  return name && name !== "Default" ? name : null;
}

function getPreview(intro: string) {
  return intro.replace(/[\u2068\u2069]/g, "");
}

export function getAbandonedCartEmailContent(
  email: ClaimedOrderEmail,
  options: StoreAlertOptions,
): StoreAlertEmailContent {
  const { locale, direction, t, isolate, brand } = getTools(email, options);
  const { order, store } = email;
  const storeName = isolate(store.name);
  const localePrefix = locale === store.defaultLocale ? "" : `/${locale}`;
  const intro = t("abandonedCart.intro", { store: storeName });
  const storeUrl = (path: string) =>
    new URL(
      `${localePrefix}${path}`,
      getStoreUrl(store, options.rootDomain, options.rootDomain),
    ).toString();

  return {
    locale,
    direction,
    subject: t("abandonedCart.subject", { store: storeName }),
    preview: getPreview(intro),
    brand,
    heading: t("abandonedCart.heading"),
    intro,
    items: order.items.map((item) => {
      const variant = getVariantLabel(item.variantName);
      return {
        name: isolate(item.productName),
        variant: variant ? isolate(variant) : null,
        detail: t("quantity", { count: item.quantity }),
        imageUrl: item.image?.url.startsWith("https://")
          ? item.image.url
          : null,
      };
    }),
    action: {
      label: t("abandonedCart.action"),
      href: storeUrl(`/cart/restore/${order.statusToken}`),
    },
    footer: t("abandonedFooter", { store: storeName }),
    unsubscribe: {
      label: t("abandonedCart.unsubscribe", { store: storeName }),
      href: storeUrl(`/cart/unsubscribe/${order.statusToken}`),
    },
  };
}

export function getLowStockEmailContent(
  email: ClaimedOrderEmail,
  items: LowStockItem[],
  options: StoreAlertOptions,
): StoreAlertEmailContent {
  const { locale, direction, t, isolate, brand } = getTools(email, options);
  const storeName = isolate(email.store.name);
  const images = new Map(
    email.order.items.map((item) => [
      `${item.productName}\n${item.variantName}`,
      item.image?.url,
    ]),
  );
  const threshold = items[0]?.threshold ?? 0;
  const intro = t("lowStock.intro", { count: items.length, threshold });

  return {
    locale,
    direction,
    subject: t("lowStock.subject", { count: items.length, store: storeName }),
    preview: getPreview(intro),
    brand,
    heading: t("lowStock.heading"),
    intro,
    items: items.map((item) => {
      const variant = getVariantLabel(item.variantName);
      const imageUrl = images.get(`${item.productName}\n${item.variantName}`);
      return {
        name: isolate(item.productName),
        variant: variant ? isolate(variant) : null,
        detail: t("lowStock.left", { count: item.inventory }),
        imageUrl: imageUrl?.startsWith("https://") ? imageUrl : null,
      };
    }),
    action: {
      label: t("lowStock.action"),
      href: new URL(
        `/dashboard/${email.store.slug}/inventory`,
        options.siteUrl,
      ).toString(),
    },
    footer: t("newOrder.footer", { store: storeName }),
    unsubscribe: null,
  };
}

export function getGiftCardEmailContent(
  email: ClaimedOrderEmail,
  options: StoreAlertOptions,
): StoreAlertEmailContent | null {
  const card = email.giftCard;
  if (!card) return null;
  const { locale, direction, t, isolate, brand } = getTools(email, options);
  const { store } = email;
  const storeName = isolate(store.name);
  const amount = isolate(formatPrice(card.amount, card.currency, locale));
  const sender = card.senderName ? isolate(card.senderName) : null;
  const message = card.message ? isolate(card.message) : null;
  const values = { store: storeName, amount, sender: sender ?? "" };
  const intro = sender
    ? message
      ? t("giftCard.introMessage", { ...values, message })
      : t("giftCard.intro", values)
    : message
      ? t("giftCard.introAnonymousMessage", { ...values, message })
      : t("giftCard.introAnonymous", values);
  const localePrefix = locale === store.defaultLocale ? "" : `/${locale}`;

  return {
    locale,
    direction,
    subject: sender
      ? t("giftCard.subject", values)
      : t("giftCard.subjectAnonymous", values),
    preview: getPreview(intro),
    brand,
    heading: t("giftCard.heading"),
    intro,
    items: [
      {
        name: isolate(card.code),
        variant: t("giftCard.codeLabel"),
        detail: amount,
        imageUrl: null,
      },
    ],
    action: {
      label: t("giftCard.action", { store: storeName }),
      href: new URL(
        localePrefix || "/",
        getStoreUrl(store, options.rootDomain, options.rootDomain),
      ).toString(),
    },
    footer: t("giftCard.footer", { store: storeName }),
    unsubscribe: null,
  };
}
