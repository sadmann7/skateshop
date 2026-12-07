import { cn } from "@skateshop/ui/lib/utils";
import { ChevronDownIcon, GlobeIcon, ShoppingBagIcon } from "lucide-react";
import Image from "next/image";

import { fontArabic } from "@/lib/fonts";
import { formatPrice } from "@/lib/format";
import { getDirection, type Locale } from "@/lib/locales";

export const storeDisplayWeight = 800;

export interface PreviewProduct {
  name: string;
  price: number;
  image: { url: string; width: number; height: number };
  note?: string;
}

export interface PreviewStore {
  name: string;
  locale: Locale;
  languageName: string;
  currency: string;
  accentColor: string;
  accentInk: string;
  headline: string;
  tagline: string;
  products: PreviewProduct[];
}

export function StorePreview({
  store,
  className,
  imageSizes,
  isAboveFold = false,
}: {
  store: PreviewStore;
  className?: string;
  imageSizes: string;
  isAboveFold?: boolean;
}) {
  const isRtl = getDirection(store.locale) === "rtl";

  return (
    <div
      lang={store.locale}
      dir={getDirection(store.locale)}
      className={cn(
        "bg-card text-start",
        isRtl && fontArabic.className,
        className,
      )}
    >
      <div className="flex h-12 items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 text-sm font-medium">
          <span
            aria-hidden="true"
            className="flex size-6 shrink-0 items-center justify-center rounded-md text-xs"
            style={{
              backgroundColor: store.accentColor,
              color: store.accentInk,
              fontWeight: storeDisplayWeight,
            }}
          >
            {store.name.charAt(0)}
          </span>
          <span className="truncate">{store.name}</span>
        </div>
        <div
          aria-hidden="true"
          className="flex items-center gap-4 text-xs text-soft-foreground"
        >
          <span className="hidden items-center gap-1 sm:flex">
            <GlobeIcon className="size-3.5" />
            {store.languageName}
            <ChevronDownIcon className="size-3" />
          </span>
          <ShoppingBagIcon className="size-4" />
        </div>
      </div>
      <div
        className="flex flex-col justify-end gap-2 px-4 pt-10 pb-6 sm:px-6 sm:pt-14 sm:pb-8"
        style={{ backgroundColor: store.accentColor, color: store.accentInk }}
      >
        <p
          className="text-[28px]/[30px] tracking-[-0.04em] text-balance sm:text-[40px]/[42px]"
          style={{ fontWeight: storeDisplayWeight }}
        >
          {store.headline}
        </p>
        <p className="max-w-md text-[13px]/5 opacity-85">{store.tagline}</p>
      </div>
      <ul className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 sm:gap-4 sm:p-6">
        {store.products.map((product, index) => (
          <li
            key={product.name}
            className={cn("flex flex-col gap-2", index >= 2 && "max-sm:hidden")}
          >
            <div className="relative aspect-square overflow-hidden rounded-md bg-muted">
              <Image
                src={product.image.url}
                alt=""
                width={product.image.width}
                height={product.image.height}
                sizes={imageSizes}
                preload={isAboveFold && index === 0}
                loading={isAboveFold ? "eager" : "lazy"}
                className="size-full object-cover"
              />
              {product.note ? (
                <span className="absolute inset-s-2 top-2 rounded-full bg-card px-2 py-0.5 text-[11px] text-foreground shadow-edge">
                  {product.note}
                </span>
              ) : null}
            </div>
            <div className="flex flex-col text-xs/4">
              <span className="truncate font-medium">{product.name}</span>
              <span className="text-soft-foreground tabular-nums">
                <bdi>
                  {formatPrice(product.price, store.currency, store.locale)}
                </bdi>
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
