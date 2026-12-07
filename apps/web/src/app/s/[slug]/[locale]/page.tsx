import type { Metadata } from "next";

import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { cn } from "@skateshop/ui/lib/utils";
import { ImageIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { type ComponentProps, Suspense } from "react";

import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { getTextLanguage } from "@/lib/locales";
import { getStoreBrandInitial, getStoreCoverText } from "@/lib/store-branding";
import {
  getLiveProductStocks,
  getStoreProducts,
  mapLocalePaths,
  productPath,
  type Storefront,
} from "@/lib/storefront";

const lowStockThreshold = 5;

function getHomePaths(storefront: Storefront) {
  return Object.fromEntries(storefront.locales.map((locale) => [locale, ""]));
}

export async function generateMetadata(): Promise<Metadata> {
  const storefront = await getCurrentStorefront();
  if (!storefront) return {};

  return {
    alternates: getAlternates(
      mapLocalePaths(getHomePaths(storefront), storefront.canonicalHref),
      storefront.locale,
      storefront.store.defaultLocale,
    ),
  };
}

export default async function StorePage() {
  const storefront = await getCurrentStorefront();
  if (!storefront) notFound();
  if (storefront.isDefaultLocalePrefixed) redirect(storefront.href());

  const { store } = storefront;
  const t = getTranslator(storefront.locale);
  const products = await getStoreProducts(store, storefront.locale);
  const alternates = mapLocalePaths(getHomePaths(storefront), storefront.href);
  const { headline, tagline } = getStoreCoverText(store, storefront.locale);
  const initial = getStoreBrandInitial(store);
  const hasPhotoCover = Boolean(store.coverImage);
  const productCountLabel =
    products.length === 1
      ? t("store.productCountOne", { count: 1 })
      : t("store.productCountMany", { count: products.length });

  return (
    <>
      <StoreHeader storefront={storefront} alternates={alternates} />
      <main id={MAIN_CONTENT_ID} className="flex flex-1 flex-col">
        <section
          style={
            hasPhotoCover
              ? undefined
              : {
                  backgroundColor: "var(--store-accent)",
                  color: "var(--store-accent-foreground)",
                }
          }
          className="relative overflow-hidden bg-foreground text-background"
        >
          {store.coverImage ? (
            <>
              <Image
                src={store.coverImage}
                alt=""
                fill
                preload
                sizes="100vw"
                className="object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-linear-to-t from-black/80 via-black/45 to-black/20"
              />
            </>
          ) : null}

          <div className="relative mx-auto flex min-h-70 max-w-7xl items-end px-4 py-6 sm:min-h-90 sm:px-10 sm:py-12">
            <div
              className={
                hasPhotoCover
                  ? "relative z-10 flex max-w-2xl min-w-0 flex-col gap-3 text-white"
                  : "relative z-10 flex max-w-2xl min-w-0 flex-col gap-3"
              }
            >
              <h1 className="text-5xl leading-[0.95] font-extrabold tracking-[-0.055em] text-balance wrap-anywhere sm:text-[80px] sm:leading-[0.95] rtl:text-[44px] rtl:leading-[1.22] rtl:font-bold rtl:tracking-normal sm:rtl:text-6xl sm:rtl:leading-[1.12]">
                {headline}
              </h1>
              {tagline ? (
                <p className="max-w-xl text-[15px] leading-relaxed text-pretty wrap-anywhere opacity-90 sm:text-[17px]">
                  {tagline}
                </p>
              ) : null}
            </div>

            {!hasPhotoCover ? (
              <div
                aria-hidden="true"
                style={{
                  backgroundColor: "var(--store-accent-foreground)",
                  color: "var(--store-accent)",
                }}
                className="pointer-events-none absolute inset-e-20 -bottom-28 hidden h-82.5 w-30 rotate-18 items-center justify-center rounded-[60px] md:flex rtl:-rotate-18"
              >
                {store.logo ? (
                  <Image
                    src={store.logo}
                    alt=""
                    width={48}
                    height={48}
                    className="size-12 -rotate-18 rounded-xl object-cover rtl:rotate-18"
                  />
                ) : (
                  <span className="-rotate-18 text-[40px] font-extrabold rtl:rotate-18">
                    {initial}
                  </span>
                )}
              </div>
            ) : null}
          </div>
        </section>

        <section
          aria-labelledby="catalog-heading"
          className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 pt-7 pb-10 sm:gap-6 sm:px-10 sm:pt-14 sm:pb-18"
        >
          <div className="flex items-baseline justify-between gap-4">
            <h2
              id="catalog-heading"
              className="text-xl font-bold tracking-[-0.03em] sm:text-[22px] rtl:tracking-normal"
            >
              {t("store.catalogTitle")}
            </h2>
            {products.length > 0 ? (
              <span className="text-sm text-muted-foreground tabular-nums">
                {productCountLabel}
              </span>
            ) : null}
          </div>

          {products.length > 0 ? (
            <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:gap-5 lg:grid-cols-4">
              {products.map((product) => {
                const formattedPrice = formatPrice(
                  product.price,
                  store.currency,
                  storefront.locale,
                );
                return (
                  <li key={product.id}>
                    <Link
                      href={storefront.href(productPath(product.slug))}
                      prefetch
                      className="group flex h-full flex-col rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <div className="relative flex aspect-[4/4.6] items-center justify-center overflow-hidden rounded-[10px] bg-muted sm:aspect-auto sm:h-75 sm:rounded-xl">
                        {product.image ? (
                          <Image
                            src={product.image.url}
                            alt=""
                            fill
                            sizes="(min-width: 1024px) 280px, (min-width: 640px) 45vw, 48vw"
                            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <ImageIcon
                            aria-hidden="true"
                            className="size-8 text-muted-foreground/35"
                          />
                        )}
                        <Suspense>
                          <ProductStockBadge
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
                      </div>
                      <div className="mt-2.5 flex flex-col gap-0.5 sm:mt-3">
                        <span
                          {...getTextLanguage(
                            product.locale,
                            storefront.locale,
                          )}
                          className="text-sm leading-snug font-medium wrap-anywhere sm:text-[15px]"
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
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-xl border border-dashed p-8 text-muted-foreground">
              {t("store.empty")}
            </p>
          )}
        </section>
      </main>
    </>
  );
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
    <span className="flex flex-wrap items-baseline gap-1.5 text-[13px] sm:text-sm">
      {product.hasMultiplePrices ? (
        <span className="text-muted-foreground">{fromLabel}</span>
      ) : null}
      <bdi dir="ltr" className="font-mono font-medium tabular-nums">
        {formattedPrice}
      </bdi>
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

  return (
    <span className="text-[13px] text-muted-foreground sm:text-sm">
      {soldOut}
    </span>
  );
}

interface ProductStockBadgeProps {
  storeId: string;
  productId: string;
  labels: { lowStock: string; soldOut: string };
}

async function ProductStockBadge({
  storeId,
  productId,
  labels,
}: ProductStockBadgeProps) {
  const stock = (await getLiveProductStocks(storeId)).get(productId) ?? 0;
  if (stock > lowStockThreshold) return null;
  if (stock > 0) {
    return (
      <Badge
        style={{
          backgroundColor: "var(--store-accent)",
          color: "var(--store-accent-foreground)",
        }}
        className="font-semibold"
      >
        {labels.lowStock.replace("{count}", String(stock))}
      </Badge>
    );
  }
  return (
    <Badge className="bg-background/90 font-medium text-muted-foreground">
      {labels.soldOut}
    </Badge>
  );
}

function Badge({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "absolute inset-s-2.5 top-2.5 rounded-full px-2 py-0.5 text-[11px] sm:inset-s-3.5 sm:top-3.5 sm:px-2.5 sm:text-xs",
        className,
      )}
      {...props}
    />
  );
}
