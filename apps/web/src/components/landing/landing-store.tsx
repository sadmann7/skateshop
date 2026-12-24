"use client";

import * as React from "react";

import { formatPrice } from "@/lib/format";
import { toSlug } from "@/lib/slug";
import { getStoreThemeStyle } from "@/lib/store-branding";

import {
  type Goods,
  goodsPresets,
  landingCurrency,
  type LandingProduct,
  type LocalizedText,
  parseOwnPrice,
} from "./goods";
import { SavedAccentScript } from "./saved-accent-script";
import { updateLandingChoices, useLandingChoices } from "./use-landing-choices";

const defaultStoreName = "Your store";
const defaultSlug = "your-store";
const ownGoodsId = "own";
const orderNumbers = ["#7C1E04B9", "#2D90F6A3", "#A5538E1C", "#E07B42D6"];

export interface Sale {
  number: string;
  product: LandingProduct;
  time: Date;
}

interface OwnProduct {
  image: string;
  name: string;
  priceText: string;
}

function repeatText(text: string): LocalizedText {
  return { en: text, es: text, de: text, ar: text };
}

function getOwnGoods(own: OwnProduct): Goods {
  const empty = {
    name: repeatText(""),
    price: 0,
    stock: 0,
    image: null,
  };
  return {
    id: ownGoodsId,
    label: "Your photo",
    headline: "Everything in the shop",
    description: repeatText(""),
    products: [
      {
        id: "own-product",
        name: repeatText(own.name.trim() || "Your product"),
        price: parseOwnPrice(own.priceText),
        stock: 10,
        image: own.image,
      },
      { id: "empty-1", ...empty },
      { id: "empty-2", ...empty },
    ],
  };
}

function setName(name: string) {
  updateLandingChoices({ name });
}

function setAccent(accent: string) {
  updateLandingChoices({ accent });
}

function useLandingStoreState() {
  const { name, accent, goodsId } = useLandingChoices();
  const [own, setOwn] = React.useState<OwnProduct | null>(null);
  const [sales, setSales] = React.useState<Sale[]>([]);

  const goods = own
    ? getOwnGoods(own)
    : (goodsPresets.find((preset) => preset.id === goodsId) ?? goodsPresets[0]);
  const goodsSales = sales.filter((sale) =>
    goods.products.some((product) => product.id === sale.product.id),
  );
  const lastSale = goodsSales.at(-1);

  function getStock(product: LandingProduct) {
    const sold = goodsSales.filter(
      (sale) => sale.product.id === product.id,
    ).length;
    return product.stock - sold;
  }

  function chooseGoods(id: string) {
    if (own) URL.revokeObjectURL(own.image);
    setOwn(null);
    updateLandingChoices({ goodsId: id });
    setSales([]);
  }

  async function choosePhoto(file: File) {
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) return false;
    bitmap.close();
    if (own) URL.revokeObjectURL(own.image);
    setOwn({
      image: URL.createObjectURL(file),
      name: own?.name ?? "",
      priceText: own?.priceText ?? "",
    });
    setSales([]);
    return true;
  }

  function updateOwn(changes: Partial<Pick<OwnProduct, "name" | "priceText">>) {
    setOwn((current) => (current ? { ...current, ...changes } : current));
  }

  function buy(product: LandingProduct) {
    if (getStock(product) <= 0) return;
    const number = orderNumbers[sales.length % orderNumbers.length]!;
    setSales((current) => [...current, { number, product, time: new Date() }]);
  }

  return {
    name,
    setName,
    storeName: name.trim() || defaultStoreName,
    slug: toSlug(name) || defaultSlug,
    accent,
    setAccent,
    themeStyle: getStoreThemeStyle(accent) as React.CSSProperties,
    goods,
    own,
    chooseGoods,
    choosePhoto,
    updateOwn,
    getStock,
    lastSale,
    saleCount: goodsSales.length,
    featured:
      goods.products.find((product) => product.id === lastSale?.product.id) ??
      goods.products[0],
    buy,
  };
}

const LandingStoreContext = React.createContext<ReturnType<
  typeof useLandingStoreState
> | null>(null);

export function LandingStore({ children }: { children: React.ReactNode }) {
  const store = useLandingStoreState();
  return (
    <LandingStoreContext value={store}>
      <div style={store.themeStyle} suppressHydrationWarning>
        <SavedAccentScript />
        {children}
      </div>
    </LandingStoreContext>
  );
}

export function useLandingStore() {
  const store = React.use(LandingStoreContext);
  if (!store) throw new Error("useLandingStore needs a LandingStore.");
  return store;
}

export function formatLandingPrice(amount: number, locale = "en") {
  return formatPrice(amount, landingCurrency, locale);
}
