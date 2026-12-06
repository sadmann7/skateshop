import type { Metadata } from "next";

import { listStoreProducts } from "@skateshop/db/storefront";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";

import { ProductPlaceholder } from "@/components/product-placeholder";
import { StoreFooter } from "@/components/store-footer";
import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import {
  getStorefront,
  mapLocalePaths,
  productPath,
  type Storefront,
} from "@/lib/storefront";

type StorePageProps = PageProps<"/s/[slug]/[locale]">;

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

  return (
    <>
      <StoreHeader storefront={storefront} alternates={alternates} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-12 px-4 pt-12 pb-20 sm:px-6 sm:pt-16 lg:px-8">
        <div className="flex flex-col gap-4">
          <h1 className="max-w-4xl text-4xl leading-[0.95] font-extrabold tracking-[-0.035em] text-balance font-stretch-expanded sm:text-6xl lg:text-7xl">
            {store.name}
          </h1>
          {store.description ? (
            <p className="max-w-xl text-lg text-pretty text-muted-foreground">
              {store.description}
            </p>
          ) : null}
        </div>
        <section aria-labelledby="products" className="flex flex-col gap-6">
          <div className="flex items-baseline justify-between gap-4 border-b pb-3">
            <h2 id="products" className="text-lg font-bold tracking-tight">
              {t("store.products")}
            </h2>
            <p className="text-sm text-muted-foreground tabular-nums">
              {t("store.productCount", { count: products.length })}
            </p>
          </div>
          {products.length > 0 ? (
            <ul className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
              {products.map((product, index) => (
                <li key={product.id}>
                  <Link
                    href={storefront.href(productPath(product.slug))}
                    className="group flex flex-col gap-3 rounded-xl focus-visible:outline-none"
                  >
                    <div className="@container relative aspect-[4/5] overflow-hidden rounded-xl bg-muted ring-ring/50 group-focus-visible:ring-3">
                      {product.image ? (
                        <Image
                          src={product.image.url}
                          alt=""
                          fill
                          preload={index < 4}
                          sizes="(min-width: 1280px) 300px, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
                          className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                        />
                      ) : (
                        <ProductPlaceholder
                          name={product.name}
                          seed={store.slug}
                          className="transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                        />
                      )}
                      {product.isSoldOut ? (
                        <span className="absolute start-3 top-3 rounded-full bg-background/90 px-2.5 py-1 text-xs font-medium shadow-xs backdrop-blur-sm">
                          {t("store.soldOut")}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="leading-snug font-semibold text-balance underline-offset-4 group-hover:underline">
                        {product.name}
                      </span>
                      <span className="text-sm text-muted-foreground tabular-nums">
                        {t("store.from", {
                          price: formatPrice(
                            product.price,
                            store.currency,
                            storefront.locale,
                          ),
                        })}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border border-dashed p-8 text-muted-foreground">
              {t("store.empty")}
            </p>
          )}
        </section>
      </main>
      <StoreFooter storefront={storefront} alternates={alternates} />
    </>
  );
}
