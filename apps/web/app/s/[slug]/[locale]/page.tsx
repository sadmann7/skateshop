import { listStoreProducts } from "@skateshop/db/storefront";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";

import { StoreHeader } from "@/components/store-header";
import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { getStorefront, productPath } from "@/lib/storefront";

export default async function StorePage({
  params,
}: PageProps<"/s/[slug]/[locale]">) {
  const { slug, locale } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) notFound();
  if (storefront.isDefaultLocalePrefixed) permanentRedirect(storefront.href());

  const { store } = storefront;
  const t = getTranslator(storefront.locale);
  const products = await listStoreProducts(getDb(), store, storefront.locale);
  const alternates = Object.fromEntries(
    storefront.locales.map((locale) => [locale, storefront.href("", locale)]),
  );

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
                  className="flex h-full flex-col gap-1 rounded-lg border p-4 transition-colors hover:bg-muted"
                >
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
