import { type ReactNode, Suspense } from "react";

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

import {
  ProductTile,
  ProductTileAction,
  ProductTileBadge,
  ProductTilePrice,
} from "./product-tile";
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
        <ProductTile
          href={storefront.href(productPath(product.slug))}
          name={product.name}
          nameProps={productLanguage}
          image={product.image}
          imageSizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
          badge={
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
          }
          price={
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
          }
          rating={
            product.rating ? (
              <RatingSummary
                rating={product.rating}
                locale={storefront.locale}
                t={t}
                className="-mt-1.5 md:-mt-2"
              />
            ) : null
          }
          action={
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
          }
        />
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
    <ProductTilePrice
      formattedPrice={formattedPrice}
      fromLabel={product.hasMultiplePrices ? fromLabel : undefined}
    />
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

  return <ProductTileAction>{children}</ProductTileAction>;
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
      <ProductTileBadge className="bg-(--s-badge-bg) text-(--s-badge-fg) shadow-(--s-badge-shadow)">
        {labels.lowStock.replace("{count}", String(stock))}
      </ProductTileBadge>
    );
  }
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-(--s-tile)/50"
      />
      <ProductTileBadge className="bg-(--s-sold-out-bg) text-(--s-sold-out-foreground)">
        {labels.soldOut}
      </ProductTileBadge>
    </>
  );
}
