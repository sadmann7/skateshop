import { Show } from "@clerk/nextjs";
import { getStoreBySlug, listStoreProducts } from "@skateshop/db/storefront";
import { Button } from "@skateshop/ui/components/button";
import { headers } from "next/headers";
import Link from "next/link";

import {
  StorePreview,
  type StorePreviewView,
} from "@/components/store-preview";
import { getDb } from "@/lib/db";
import { fontArabic } from "@/lib/fonts";
import { formatPrice, getLanguageName } from "@/lib/format";
import { getDirection, isLocale, type Locale } from "@/lib/locales";
import { demoStoreSlug, previewStoreSlugs } from "@/lib/site";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

const facts = [
  {
    title: "Its own address",
    body: "Every store lives on a subdomain you pick when you open it, with its own pages and checkout.",
  },
  {
    title: "Its own languages",
    body: "Sell in English, Spanish, German or Arabic. Each language gets its own product names, links and right-to-left layout where it needs one.",
  },
  {
    title: "Its own Stripe account",
    body: "Payments go straight to the store's Stripe account. Buyers check out as guests, without making an account.",
  },
];

type Store = NonNullable<Awaited<ReturnType<typeof getStoreBySlug>>>;

async function getPreviewViews(stores: Store[], host: string) {
  const db = getDb();
  const rootDomain = getRootDomain();

  const views = await Promise.all(
    stores.map(async (store) => {
      const locales = store.locales.filter(isLocale);
      const catalogs = await Promise.all(
        locales.map((locale) => listStoreProducts(db, store, locale)),
      );
      const shownIds = (
        catalogs[locales.indexOf(store.defaultLocale as Locale)] ??
        catalogs[0] ??
        []
      )
        .slice(0, 2)
        .map((product) => product.id);
      const storeUrl = getStoreUrl(store.slug, host, rootDomain);

      return locales.map((locale, index): StorePreviewView => {
        const products = new Map(
          (catalogs[index] ?? []).map((product) => [product.id, product]),
        );
        const path = locale === store.defaultLocale ? "" : `/${locale}`;
        const dir = getDirection(locale);
        return {
          id: `${store.slug}-${locale}`,
          slug: store.slug,
          name: store.name,
          locale,
          languageName: getLanguageName(locale) ?? locale,
          dir,
          fontFamily:
            dir === "rtl"
              ? `var(--font-sans), ${fontArabic.style.fontFamily}`
              : undefined,
          host: `${store.slug}.${rootDomain}`,
          path,
          href: `${storeUrl}${path}`,
          products: shownIds.flatMap((id) => {
            const product = products.get(id);
            return product
              ? [
                  {
                    id,
                    name: product.name,
                    price: formatPrice(product.price, store.currency, locale),
                  },
                ]
              : [];
          }),
        };
      });
    }),
  );
  return views.flat();
}

export default async function Page() {
  const host = (await headers()).get("host") ?? "";
  const stores = (
    await Promise.all(
      previewStoreSlugs.map((slug) => getStoreBySlug(getDb(), slug)),
    )
  ).filter((store) => store !== null && store !== undefined);
  const demoStore = stores.find((store) => store.slug === demoStoreSlug);
  const previewViews = await getPreviewViews(stores, host);

  return (
    <main>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pt-16 pb-16 sm:px-6 sm:pt-24 sm:pb-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:gap-16">
        <div className="flex flex-col gap-8">
          <h1 className="max-w-4xl text-[2.5rem] leading-[0.98] font-extrabold tracking-[-0.035em] text-balance font-stretch-expanded sm:text-6xl">
            Open a store on its own subdomain, in its own languages
          </h1>
          <p className="max-w-xl text-lg text-pretty text-muted-foreground">
            Skateshop is open source multi-store commerce. Each store sells
            through its own Stripe account and takes guest checkout. It is being
            rebuilt from scratch.
          </p>
          <div className="flex flex-wrap gap-3">
            <Show when="signed-out">
              <Button size="lg" render={<Link href="/sign-up" />}>
                Open a store
              </Button>
            </Show>
            <Show when="signed-in">
              <Button size="lg" render={<Link href="/dashboard" />}>
                Go to your stores
              </Button>
            </Show>
            {demoStore && (
              <Button
                size="lg"
                variant="outline"
                render={
                  <a
                    href={getStoreUrl(demoStore.slug, host, getRootDomain())}
                  />
                }
              >
                See a demo store
              </Button>
            )}
            <Button
              size="lg"
              variant="ghost"
              render={<a href="https://github.com/sadmann7/skateshop" />}
            >
              View on GitHub
            </Button>
          </div>
        </div>
        {previewViews.length > 0 ? <StorePreview views={previewViews} /> : null}
      </section>
      <section aria-labelledby="how-it-works" className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-14 sm:px-6 sm:py-20">
          <h2
            id="how-it-works"
            className="text-2xl font-bold tracking-tight font-stretch-semi-expanded"
          >
            What every store gets
          </h2>
          <ul className="grid gap-8 sm:grid-cols-3">
            {facts.map((fact) => (
              <li key={fact.title} className="flex flex-col gap-2">
                <h3 className="font-semibold">{fact.title}</h3>
                <p className="text-sm text-pretty text-muted-foreground">
                  {fact.body}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
