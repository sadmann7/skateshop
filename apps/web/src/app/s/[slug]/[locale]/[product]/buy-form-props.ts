import type { Translator } from "@/lib/i18n";
import type { Storefront } from "@/lib/storefront";

import { formatPrice } from "@/lib/format";
import { hasStoreAccent } from "@/lib/store-branding";

import type { BuyFormProps } from "./buy-form";

interface BuyFormProduct {
  name: string;
  optionNames: string[];
  variants: { id: string; name: string; price: number }[];
}

export function getBuyFormProps(
  storefront: Storefront,
  product: BuyFormProduct,
  t: Translator,
): BuyFormProps {
  const { store } = storefront;
  return {
    slug: store.slug,
    locale: storefront.locale,
    productName: product.name,
    cartHref: storefront.href("/cart"),
    hasAccent: hasStoreAccent(store.accentColor),
    canAcceptPayments: store.canAcceptPayments,
    lineQuantityLimit: store.lineQuantityLimit,
    variants: product.variants.map((variant) => ({
      id: variant.id,
      name: variant.name,
      price: formatPrice(variant.price, store.currency, storefront.locale),
      stock: 0,
      isSoldOut: false,
    })),
    labels: {
      options:
        product.optionNames.length > 0
          ? product.optionNames.join(" / ")
          : t("store.variants"),
      addToCart: t("cart.add"),
      adding: t("cart.adding"),
      soldOut: t("store.soldOut"),
      variantSoldOut: t("store.variantSoldOut", { variant: "{variant}" }),
      variantsSoldOut: t("store.variantsSoldOut", { variants: "{variants}" }),
      chosenSoldOut: t("store.chosenSoldOut", { variant: "{variant}" }),
      chosenMissing: t("store.chosenMissing"),
      added: t("cart.added"),
      viewCart: t("cart.view"),
      inStock: t("store.inStock", { count: "{count}" }),
      orderLimit: t("store.orderLimit", { count: store.lineQuantityLimit }),
    },
    errors: {
      soldOut: t("checkout.soldOut"),
      limit: t("cart.limit"),
      orderLimit: t("cart.orderLimit", { count: store.lineQuantityLimit }),
      full: t("cart.full"),
      unavailable: t("checkout.unavailable"),
      network: t("cart.network"),
    },
  };
}

export function withLiveStock(
  props: BuyFormProps,
  stock: {
    canAcceptPayments: boolean;
    inventory: Record<string, number | null>;
  },
): BuyFormProps {
  return {
    ...props,
    canAcceptPayments: stock.canAcceptPayments,
    variants: props.variants.map((variant) => ({
      ...variant,
      stock: stock.inventory[variant.id] ?? 0,
      isSoldOut: (stock.inventory[variant.id] ?? 0) < 1,
    })),
  };
}
