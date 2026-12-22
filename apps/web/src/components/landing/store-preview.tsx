"use client";

import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import { LockIcon, ShoppingBagIcon } from "lucide-react";

import {
  cardActionClassName,
  CardActionIcon,
} from "@/app/s/[slug]/[locale]/card-action";
import {
  ProductTile,
  ProductTileAction,
  ProductTileBadge,
  ProductTilePrice,
} from "@/app/s/[slug]/[locale]/product-tile";
import { getStoreBrandInitial } from "@/lib/store-branding";
import {
  getStoreStyleAttributes,
  resolveStoreStyle,
  storeStyleDefaults,
} from "@/lib/store-styles";

import { formatLandingPrice, useLandingStore } from "./landing-store";

const lowStockThreshold = 5;

const surfaceAttributes = getStoreStyleAttributes(
  resolveStoreStyle({
    style: "plain",
    colorMode: "system",
    ...storeStyleDefaults.plain,
  }),
  true,
);

const surfaceStyle = {
  "--s-font-sans": "var(--font-sans)",
} as React.CSSProperties;

export function StoreSurface({
  className,
  style,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-surface="store"
      {...surfaceAttributes}
      style={{ ...surfaceStyle, ...style }}
      className={cn(
        "flex flex-col overflow-hidden rounded-xl bg-(--s-background) font-(family-name:--s-font-ui) text-(--s-foreground)",
        className,
      )}
      {...props}
    />
  );
}

export function StoreBar({ children }: { children?: React.ReactNode }) {
  const { storeName, slug } = useLandingStore();
  return (
    <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-(--s-line) px-4 sm:px-5">
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-(--s-radius-button) bg-(--s-brand-tile-bg) font-semibold text-(--s-brand-tile-fg) shadow-(--s-accent-edge)"
        >
          {getStoreBrandInitial({ name: storeName, slug })}
        </span>
        <bdi className="s-wordmark truncate text-base">{storeName}</bdi>
      </span>
      {children}
    </div>
  );
}

export function StorePreview({
  domain,
  className,
}: {
  domain: string;
  className?: string;
}) {
  const { slug, goods, getStock, buy, saleCount } = useLandingStore();

  return (
    <StoreSurface className={className}>
      <div
        dir="ltr"
        className="flex h-10 shrink-0 items-center gap-2 border-b border-(--s-line) bg-(--s-subtle) px-4 text-sm text-(--s-body) sm:px-5"
      >
        <LockIcon aria-hidden="true" className="size-3.5 shrink-0" />
        <span translate="no" className="truncate">
          {slug}.{domain}
        </span>
      </div>
      <StoreBar>
        <span
          aria-hidden="true"
          className="relative -me-2.5 flex size-10 items-center justify-center"
        >
          <ShoppingBagIcon className="size-5" />
          {saleCount > 0 ? (
            <span className="absolute inset-e-0 top-0 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-(--s-action) px-1 text-xs font-medium text-(--s-action-foreground) tabular-nums">
              {saleCount}
            </span>
          ) : null}
        </span>
      </StoreBar>
      <p className="s-heading bg-(--s-cover-bg) px-4 py-5 text-2xl/7 text-balance text-(--s-cover-fg) sm:px-5 sm:py-7 sm:text-[1.75rem]/8">
        {goods.headline}
      </p>
      <ul className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 sm:gap-4 sm:p-5 lg:max-xl:grid-cols-2">
        {goods.products.map((product, index) => {
          const stock = getStock(product);
          const isEmpty = product.image === null;
          return (
            <ProductTile
              key={product.id}
              name={product.name.en}
              image={product.image ? { url: product.image } : null}
              imageSizes="(min-width: 1024px) 200px, (min-width: 640px) 30vw, 45vw"
              isImageEager
              badge={
                !isEmpty && stock <= lowStockThreshold ? (
                  <ProductTileBadge className="bg-(--s-badge-bg) text-(--s-badge-fg) shadow-(--s-badge-shadow)">
                    {stock === 0 ? "Sold out" : `${stock} left`}
                  </ProductTileBadge>
                ) : null
              }
              price={
                isEmpty ? null : (
                  <ProductTilePrice
                    formattedPrice={formatLandingPrice(product.price)}
                  />
                )
              }
              action={
                isEmpty ? null : (
                  <ProductTileAction>
                    <Button
                      type="button"
                      aria-disabled={stock === 0}
                      onClick={() => buy(product)}
                      className={cn(
                        cardActionClassName,
                        "aria-disabled:cursor-not-allowed aria-disabled:text-(--s-soft) aria-disabled:*:opacity-40",
                      )}
                    >
                      <CardActionIcon status="idle" />
                      <span className="sr-only">Buy {product.name.en}</span>
                    </Button>
                  </ProductTileAction>
                )
              }
              className={
                index === 2 ? "max-sm:hidden lg:max-xl:hidden" : undefined
              }
            />
          );
        })}
      </ul>
    </StoreSurface>
  );
}
