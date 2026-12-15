import { cn } from "@skateshop/ui/lib/utils";
import { ImageIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { type ComponentProps, type ReactNode, Suspense } from "react";

import type { Translator } from "@/lib/i18n";

import { RatingSummary } from "@/components/product-rating";
import { formatPrice } from "@/lib/format";
import { getTextLanguage } from "@/lib/locales";
import {
  type CatalogProduct,
  getLiveCanAcceptPayments,
  getLiveProductStocks,
  productPath,
  type Storefront,
} from "@/lib/storefront";

import type { StoreCatalogItem, StoreSortLabels } from "./store-catalog";

import { QuickAddButton } from "./quick-add-button";
import { QuickView } from "./quick-view";

const lowStockThreshold = 5;

export function getSortLabels(t: Translator): StoreSortLabels {
  return {
    label: t("store.sortLabel"),
    featured: t("store.sortFeatured"),
    newest: t("store.sortNewest"),
    priceAsc: t("store.sortPriceAsc"),
    priceDesc: t("store.sortPriceDesc"),
  };
}

export function getProductCountLabel(t: Translator, count: number) {
  return count === 1
    ? t("store.productCountOne", { count: 1 })
    : t("store.productCountMany", { count });
}

export function getCatalogItems(
  storefront: Storefront,
  products: CatalogProduct[],
  t: Translator,
): StoreCatalogItem[] {
  const { store } = storefront;
  const quickAddLabels = {
    add: t("cart.add"),
    adding: t("cart.adding"),
    added: t("cart.addedShort"),
    addedStatus: t("cart.added"),
  };
  const quickAddErrors = {
    soldOut: t("checkout.soldOut"),
    limit: t("cart.limit"),
    orderLimit: t("cart.orderLimit", { count: store.lineQuantityLimit }),
    full: t("cart.full"),
    unavailable: t("checkout.unavailable"),
    network: t("cart.network"),
  };
  const quickViewLabels = {
    trigger: t("store.chooseOptions"),
    close: t("store.closeQuickView"),
    details: t("store.viewDetails"),
    error: t("store.quickViewError"),
    retry: t("store.quickViewRetry"),
  };

  return products.map((product) => {
    const productLanguage = getTextLanguage(product.locale, storefront.locale);
    const formattedPrice = formatPrice(
      product.price,
      store.currency,
      storefront.locale,
    );

    return {
      id: product.id,
      price: product.price,
      createdAt: product.createdAt,
      node: (
        <li className="group relative">
          <Link
            href={storefront.href(productPath(product.slug))}
            prefetch
            className="flex h-full flex-col gap-2.5 rounded-(--s-radius-tile) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:ring-offset-4 focus-visible:ring-offset-(--s-background) focus-visible:outline-none md:gap-3"
          >
            <div className="relative flex aspect-4/5 items-center justify-center overflow-hidden rounded-(--s-radius-tile) bg-(--s-tile) shadow-(--s-tile-shadow-phone) transition-[box-shadow,background-color] duration-150 group-hover:bg-(--s-tile-hover) group-hover:shadow-(--s-tile-shadow-hover) md:shadow-(--s-tile-shadow)">
              {product.image ? (
                <Image
                  src={product.image.url}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
                  className="object-cover"
                />
              ) : (
                <ImageIcon
                  aria-hidden="true"
                  className="size-8 text-(--s-soft)/35"
                />
              )}
              <Suspense>
                <ProductTileOverlay
                  storeId={store.id}
                  productId={product.id}
                  labels={{
                    lowStock: t("store.lowStock", {
                      count: "{count}",
                    }),
                    soldOut: t("store.soldOut"),
                  }}
                />
              </Suspense>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-(--s-tile-ring-overlay) transition-shadow duration-150 group-hover:shadow-(--s-tile-ring-overlay-hover)"
              />
            </div>

            <div className="flex flex-col gap-0.5 text-sm/5 md:flex-row md:items-baseline md:justify-between md:gap-3 md:text-base/6">
              <span
                {...productLanguage}
                className="min-w-0 truncate text-(--s-foreground) transition-colors duration-150 md:text-(--s-body) md:group-hover:text-(--s-foreground)"
              >
                {product.name}
              </span>
              <Suspense
                fallback={
                  <ProductPrice
                    product={product}
                    formattedPrice={formattedPrice}
                    fromLabel={t("store.fromLabel")}
                  />
                }
              >
                <LiveProductPrice
                  storeId={store.id}
                  product={product}
                  formattedPrice={formattedPrice}
                  fromLabel={t("store.fromLabel")}
                  soldOut={t("store.soldOut")}
                />
              </Suspense>
            </div>
            {product.rating ? (
              <RatingSummary
                rating={product.rating}
                locale={storefront.locale}
                t={t}
                className="-mt-1.5 md:-mt-2"
              />
            ) : null}
          </Link>
          <Suspense>
            <LiveProductCardAction storeId={store.id} productId={product.id}>
              {product.singleVariantId ? (
                <QuickAddButton
                  slug={store.slug}
                  locale={storefront.locale}
                  variantId={product.singleVariantId}
                  productName={product.name}
                  labels={quickAddLabels}
                  errors={quickAddErrors}
                />
              ) : (
                <QuickView
                  dataUrl={storefront.href(
                    `/meta/product/${encodeURIComponent(product.slug)}/quick-view`,
                  )}
                  productName={product.name}
                  productLanguage={productLanguage}
                  image={product.image}
                  labels={quickViewLabels}
                />
              )}
            </LiveProductCardAction>
          </Suspense>
        </li>
      ),
    };
  });
}

interface ProductPriceProps {
  product: { hasMultiplePrices: boolean };
  formattedPrice: string;
  fromLabel: string;
}

function ProductPrice({
  product,
  formattedPrice,
  fromLabel,
}: ProductPriceProps) {
  return (
    <span className="inline-flex shrink-0 flex-wrap items-baseline gap-1 text-(--s-soft) tabular-nums">
      {product.hasMultiplePrices ? <span>{fromLabel}</span> : null}
      <bdi dir="ltr">{formattedPrice}</bdi>
    </span>
  );
}

interface LiveProductPriceProps extends ProductPriceProps {
  storeId: string;
  product: { id: string; hasMultiplePrices: boolean };
  soldOut: string;
}

async function LiveProductPrice({
  storeId,
  soldOut,
  ...props
}: LiveProductPriceProps) {
  const stocks = await getLiveProductStocks(storeId);
  if ((stocks.get(props.product.id) ?? 0) > 0)
    return <ProductPrice {...props} />;

  return <span className="shrink-0 text-(--s-soft)">{soldOut}</span>;
}

interface LiveProductCardActionProps {
  storeId: string;
  productId: string;
  children: ReactNode;
}

async function LiveProductCardAction({
  storeId,
  productId,
  children,
}: LiveProductCardActionProps) {
  const [stocks, canAcceptPayments] = await Promise.all([
    getLiveProductStocks(storeId),
    getLiveCanAcceptPayments(storeId),
  ]);
  if (!canAcceptPayments || (stocks.get(productId) ?? 0) < 1) return null;

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex aspect-4/5 flex-col items-end justify-end p-2 md:p-3">
      <div className="pointer-events-auto max-w-full">{children}</div>
    </div>
  );
}

interface ProductTileOverlayProps {
  storeId: string;
  productId: string;
  labels: { lowStock: string; soldOut: string };
}

async function ProductTileOverlay({
  storeId,
  productId,
  labels,
}: ProductTileOverlayProps) {
  const stock = (await getLiveProductStocks(storeId)).get(productId) ?? 0;
  if (stock > lowStockThreshold) return null;
  if (stock > 0) {
    return (
      <TileBadge className="bg-(--s-badge-bg) text-(--s-badge-fg) shadow-(--s-badge-shadow)">
        {labels.lowStock.replace("{count}", String(stock))}
      </TileBadge>
    );
  }
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-(--s-tile)/50"
      />
      <TileBadge className="bg-(--s-sold-out-bg) text-(--s-sold-out-foreground)">
        {labels.soldOut}
      </TileBadge>
    </>
  );
}

function TileBadge({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "absolute inset-s-2.5 top-2.5 z-10 inline-flex h-5.5 items-center rounded-(--s-radius-button) px-2 text-xs/5.5 font-medium md:inset-s-3 md:top-3",
        className,
      )}
      {...props}
    />
  );
}
