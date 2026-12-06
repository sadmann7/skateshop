import type { Metadata } from "next";

import { ImageIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import {
  getSoldOutProductIds,
  getStoreProducts,
  mapLocalePaths,
  productPath,
  type Storefront,
} from "@/lib/storefront";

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
  if (storefront.isDefaultLocalePrefixed) permanentRedirect(storefront.href());

  const { store } = storefront;
  const t = getTranslator(storefront.locale);
  const products = await getStoreProducts(store, storefront.locale);
  const alternates = mapLocalePaths(getHomePaths(storefront), storefront.href);

  return (
    <>
      <StoreHeader storefront={storefront} alternates={alternates} />
      <main className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-12 sm:px-6 sm:py-16">
        <div className="flex flex-col gap-3">
          <h1 className="text-4xl leading-none font-extrabold tracking-[-0.03em] text-balance font-stretch-expanded sm:text-6xl">
            {store.name}
          </h1>
          {store.description ? (
            <p className="max-w-xl text-lg text-pretty text-muted-foreground">
              {store.description}
            </p>
          ) : null}
        </div>
        {products.length > 0 ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => {
              const price = (
                <span className="font-medium tabular-nums">
                  {t("store.from", {
                    price: formatPrice(
                      product.price,
                      store.currency,
                      storefront.locale,
                    ),
                  })}
                </span>
              );

              return (
                <li key={product.id}>
                  <Link
                    href={storefront.href(productPath(product.slug))}
                    prefetch
                    className="group flex h-full flex-col overflow-hidden rounded-xl border bg-card transition-colors hover:border-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <div className="relative flex aspect-square items-center justify-center overflow-hidden border-b bg-muted">
                      {product.image ? (
                        <Image
                          src={product.image.url}
                          alt=""
                          fill
                          sizes="(min-width: 1024px) 370px, (min-width: 640px) 50vw, 100vw"
                          className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <ImageIcon
                          aria-hidden="true"
                          className="size-8 text-muted-foreground/40"
                        />
                      )}
                    </div>
                    <div className="flex flex-1 flex-col justify-between gap-6 p-5 sm:p-6">
                      <span className="text-xl leading-tight font-bold tracking-tight text-balance font-stretch-semi-expanded">
                        {product.name}
                      </span>
                      <Suspense fallback={price}>
                        <ProductAvailability
                          storeId={store.id}
                          productId={product.id}
                          soldOut={t("store.soldOut")}
                        >
                          {price}
                        </ProductAvailability>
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
      </main>
    </>
  );
}

interface ProductAvailabilityProps {
  storeId: string;
  productId: string;
  soldOut: string;
  children: ReactNode;
}

async function ProductAvailability({
  storeId,
  productId,
  soldOut,
  children,
}: ProductAvailabilityProps) {
  const soldOutProductIds = await getSoldOutProductIds(storeId);
  if (!soldOutProductIds.has(productId)) return children;

  return (
    <span className="self-start rounded-full bg-muted px-2.5 py-0.5 text-sm font-medium text-muted-foreground">
      {soldOut}
    </span>
  );
}
