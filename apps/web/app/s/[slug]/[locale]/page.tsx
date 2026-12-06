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
      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            {store.name}
          </h1>
          {store.description ? (
            <p className="max-w-prose text-muted-foreground">
              {store.description}
            </p>
          ) : null}
        </div>
        {products.length > 0 ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <li key={product.id}>
                <Link
                  href={storefront.href(productPath(product.slug))}
                  className="group flex h-full flex-col gap-1 rounded-lg border p-3 transition-colors hover:bg-muted"
                >
                  <div className="relative mb-2 flex aspect-square items-center justify-center overflow-hidden rounded-md bg-muted">
                    {product.image ? (
                      <Image
                        src={product.image.url}
                        alt=""
                        fill
                        sizes="(min-width: 1024px) 320px, (min-width: 640px) 50vw, 100vw"
                        className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <ImageIcon
                        aria-hidden="true"
                        className="size-8 text-muted-foreground/40"
                      />
                    )}
                  </div>
                  <span className="font-medium">{product.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {product.isSoldOut
                      ? t("store.soldOut")
                      : t("store.from", {
                          price: formatPrice(
                            product.price,
                            store.currency,
                            storefront.locale,
                          ),
                        })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">{t("store.empty")}</p>
        )}
      </main>
    </>
  );
}
