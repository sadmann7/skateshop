import type { Metadata } from "next";

import { listStoreProducts } from "@skateshop/db/storefront";
import { ImageIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";

import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { getStoreBrandInitial, getStoreCoverText } from "@/lib/store-branding";
import {
  getStorefront,
  mapLocalePaths,
  productPath,
  type Storefront,
} from "@/lib/storefront";

type StorePageProps = PageProps<"/s/[slug]/[locale]">;

const lowStockThreshold = 5;

function getHomePaths(storefront: Storefront) {
  return Object.fromEntries(storefront.locales.map((locale) => [locale, ""]));
}

export async function generateMetadata({
  params,
}: StorePageProps): Promise<Metadata> {
  const { slug, locale } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) return {};

  return {
    alternates: getAlternates(
      mapLocalePaths(getHomePaths(storefront), storefront.canonicalHref),
      storefront.locale,
      storefront.store.defaultLocale,
    ),
  };
}

export default async function StorePage({ params }: StorePageProps) {
  const { slug, locale } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) notFound();
  if (storefront.isDefaultLocalePrefixed) permanentRedirect(storefront.href());

  const { store } = storefront;
  const t = getTranslator(storefront.locale);
  const products = await listStoreProducts(getDb(), store, storefront.locale);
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
      <main className="flex flex-1 flex-col">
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
                className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/45 to-black/20"
              />
            </>
          ) : null}

          <div className="relative mx-auto flex min-h-[280px] max-w-7xl items-end px-4 py-6 sm:min-h-[360px] sm:px-10 sm:py-12">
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
                className="pointer-events-none absolute end-20 -bottom-28 hidden h-[330px] w-[120px] rotate-18 items-center justify-center rounded-[60px] md:flex rtl:-rotate-18"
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
                const isLowStock =
                  product.stock > 0 && product.stock <= lowStockThreshold;

                return (
                  <li key={product.id}>
                    <Link
                      href={storefront.href(productPath(product.slug))}
                      className="group flex h-full flex-col rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <div className="relative flex aspect-[4/4.6] items-center justify-center overflow-hidden rounded-[10px] bg-muted sm:aspect-auto sm:h-[300px] sm:rounded-xl">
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
                        {isLowStock ? (
                          <span
                            style={{
                              backgroundColor: "var(--store-accent)",
                              color: "var(--store-accent-foreground)",
                            }}
                            className="absolute start-2.5 top-2.5 rounded-full px-2 py-0.5 text-[11px] font-semibold sm:start-3.5 sm:top-3.5 sm:px-2.5 sm:text-xs"
                          >
                            {t("store.lowStock", { count: product.stock })}
                          </span>
                        ) : product.isSoldOut ? (
                          <span className="absolute start-2.5 top-2.5 rounded-full bg-background/90 px-2 py-0.5 text-[11px] font-medium text-muted-foreground sm:start-3.5 sm:top-3.5 sm:px-2.5 sm:text-xs">
                            {t("store.soldOut")}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-2.5 flex flex-col gap-0.5 sm:mt-3">
                        <span className="text-sm leading-snug font-medium wrap-anywhere sm:text-[15px]">
                          {product.name}
                        </span>
                        {product.isSoldOut ? (
                          <span className="text-[13px] text-muted-foreground sm:text-sm">
                            {t("store.soldOut")}
                          </span>
                        ) : (
                          <span className="flex flex-wrap items-baseline gap-1.5 text-[13px] sm:text-sm">
                            {product.hasMultiplePrices ? (
                              <span className="text-muted-foreground">
                                {t("store.fromLabel")}
                              </span>
                            ) : null}
                            <bdi
                              dir="ltr"
                              className="font-mono font-medium tabular-nums"
                            >
                              {formattedPrice}
                            </bdi>
                          </span>
                        )}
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
