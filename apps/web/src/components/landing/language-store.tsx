"use client";

import {
  RadioGroup,
  RadioGroupItem,
} from "@skateshop/ui/components/radio-group";
import { cn } from "@skateshop/ui/lib/utils";
import { ImageIcon, SearchIcon, ShoppingBagIcon } from "lucide-react";
import Image from "next/image";
import * as React from "react";

import {
  getDirection,
  type Locale,
  localeNativeNames,
  locales,
} from "@/lib/locales";

import { formatLandingPrice, useLandingStore } from "./landing-store";
import { StoreBar, StoreSurface } from "./store-preview";

export interface StoreLabels {
  allProducts: string;
  inStock: string;
  soldOut: string;
  add: string;
  secure: string;
}

export function LanguageStore({
  labels,
  arabicClassName,
}: {
  labels: Record<Locale, StoreLabels>;
  arabicClassName: string;
}) {
  const [locale, setLocale] = React.useState<Locale>("es");
  const { goods, own, getStock } = useLandingStore();
  const product = goods.products[own ? 0 : 1];
  const stock = getStock(product);
  const text = labels[locale];

  return (
    <div className="mt-10 grid grid-cols-1 gap-8 sm:mt-14 lg:grid-cols-12 lg:gap-6">
      <RadioGroup
        aria-label="Store language"
        value={locale}
        onValueChange={(value) => setLocale(value as Locale)}
        className="flex w-auto flex-row flex-wrap content-start gap-x-6 gap-y-1 lg:col-span-5 lg:flex-col"
      >
        {locales.map((item) => (
          <label
            key={item}
            lang={item}
            className={cn(
              "landing-display relative flex min-h-11 w-fit cursor-pointer items-center rounded-md text-3xl tracking-[-0.03em] text-muted-foreground outline-offset-2 transition-colors hover:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-current has-focus-visible:outline-solid has-data-checked:text-foreground has-data-checked:underline has-data-checked:decoration-(--store-accent) has-data-checked:decoration-4 has-data-checked:underline-offset-8 has-data-checked:[text-decoration-skip-ink:none] lg:text-5xl/16",
              item === "ar" && "tracking-normal",
            )}
          >
            <RadioGroupItem
              value={item}
              aria-label={localeNativeNames[item]}
              className="absolute inset-0 aspect-auto size-full opacity-0"
            />
            {localeNativeNames[item]}
          </label>
        ))}
      </RadioGroup>
      <div className="min-w-0 lg:col-span-7">
        <StoreSurface
          lang={locale}
          dir={getDirection(locale)}
          className={cn("shadow-edge", locale === "ar" && arabicClassName)}
          style={
            locale === "ar"
              ? ({
                  "--s-font-ui": "var(--s-font-arabic), var(--font-sans)",
                  "--s-font-heading": "var(--s-font-arabic), var(--font-sans)",
                  "--s-heading-tracking": "normal",
                } as React.CSSProperties)
              : undefined
          }
        >
          <StoreBar>
            <span aria-hidden="true" className="flex items-center gap-4">
              <span className="text-sm font-medium uppercase">{locale}</span>
              <SearchIcon className="size-5" />
              <ShoppingBagIcon className="size-5" />
            </span>
          </StoreBar>
          <div className="grid gap-5 p-4 sm:grid-cols-2 sm:gap-8 sm:p-6">
            <div className="relative aspect-4/3 overflow-hidden rounded-(--s-radius-tile) bg-(--s-tile) sm:aspect-5/4">
              {product.image ? (
                <Image
                  src={product.image}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 400px, (min-width: 640px) 45vw, 90vw"
                  className="object-cover"
                />
              ) : (
                <ImageIcon aria-hidden="true" className="m-auto size-8" />
              )}
            </div>
            <div className="flex flex-col items-start">
              <p className="text-sm/5 text-(--s-soft)">{text.allProducts}</p>
              <h3 className="s-heading mt-2 text-2xl/8 text-balance sm:text-3xl/9">
                {product.name[locale]}
              </h3>
              <p className="mt-1 text-xl/7 tabular-nums">
                <bdi dir="ltr">{formatLandingPrice(product.price, locale)}</bdi>
              </p>
              {goods.description[locale] ? (
                <p className="mt-4 text-base/6 text-pretty text-(--s-body)">
                  {goods.description[locale]}
                </p>
              ) : null}
              <p className="mt-4 text-sm/5 text-(--s-body)">
                {text.inStock.replace("{count}", String(stock))}
              </p>
              <span className="mt-auto w-full pt-5">
                <span
                  className={cn(
                    "flex h-12 w-full items-center justify-center rounded-(--s-radius-button) bg-(--store-accent) font-medium text-(--store-accent-foreground) shadow-(--s-accent-edge)",
                    stock === 0 && "opacity-50",
                  )}
                >
                  {stock === 0 ? text.soldOut : text.add}
                </span>
              </span>
              <p className="mt-3 text-sm/5 text-(--s-soft)">{text.secure}</p>
            </div>
          </div>
        </StoreSurface>
      </div>
    </div>
  );
}
