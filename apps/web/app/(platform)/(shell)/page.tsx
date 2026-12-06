import { Show } from "@clerk/nextjs";
import { getStoreBySlug, listStoreProducts } from "@skateshop/db/storefront";
import { Button } from "@skateshop/ui/components/button";
import { headers } from "next/headers";
import Link from "next/link";

import { PlyEdge } from "@/components/ply-edge";
import { getDb } from "@/lib/db";
import { formatPrice, getLanguageName } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { getDirection, isLocale } from "@/lib/locales";
import { demoStoreSlugs } from "@/lib/site";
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

async function loadDemoStores() {
  const db = getDb();
  const stores = await Promise.all(
    demoStoreSlugs.map((slug) => getStoreBySlug(db, slug)),
  );

  return Promise.all(
    stores.flatMap((store) => {
      if (!store || !isLocale(store.defaultLocale)) return [];
      const locale = store.defaultLocale;
      return [
        listStoreProducts(db, store, locale).then((products) => ({
          store,
          locale,
          products: products.slice(0, 4),
        })),
      ];
    }),
  );
}

export default async function Page() {
  const host = (await headers()).get("host") ?? "";
  const demoStores = await loadDemoStores();

  return (
    <main>
      <section className="mx-auto flex max-w-6xl flex-col gap-8 px-4 pt-16 pb-14 sm:px-6 sm:pt-24 sm:pb-20">
        <h1 className="max-w-4xl text-[2.5rem] leading-[0.98] font-extrabold tracking-[-0.035em] text-balance font-stretch-expanded sm:text-6xl lg:text-7xl">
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
          <Button
            size="lg"
            variant="outline"
            render={<a href="https://github.com/sadmann7/skateshop" />}
          >
            View on GitHub
          </Button>
        </div>
      </section>
      <PlyEdge className="h-9 sm:h-12" />
      {demoStores.length > 0 && (
        <section
          aria-labelledby="demo-stores"
          className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-14 sm:px-6 sm:py-20"
        >
          <div className="flex flex-col gap-2">
            <h2
              id="demo-stores"
              className="text-2xl font-bold tracking-tight font-stretch-semi-expanded"
            >
              Demo stores
            </h2>
            <p className="max-w-xl text-muted-foreground">
              They run on this deployment, each in its own languages and
              currency.
            </p>
          </div>
          <ul className="grid gap-5 md:grid-cols-2">
            {demoStores.map(({ store, locale, products }) => {
              const href = getStoreUrl(store.slug, host, getRootDomain());
              const address = href.replace(/^https?:\/\//, "");
              const t = getTranslator(locale);

              return (
                <li key={store.id}>
                  <a
                    href={href}
                    className="group flex h-full flex-col overflow-hidden rounded-xl border bg-card transition-colors hover:border-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <div className="flex items-center justify-between gap-3 border-b bg-muted/60 px-4 py-2.5 text-xs text-muted-foreground">
                      <span className="truncate font-medium text-foreground">
                        {address}
                      </span>
                      <span className="shrink-0">
                        {store.locales
                          .filter(isLocale)
                          .map((code) => getLanguageName(code))
                          .join(", ")}{" "}
                        / {store.currency.toUpperCase()}
                      </span>
                    </div>
                    <div
                      lang={locale}
                      dir={getDirection(locale)}
                      className="flex flex-1 flex-col gap-5 p-5 sm:p-6"
                    >
                      <div className="flex flex-col gap-1">
                        <span className="text-2xl font-extrabold tracking-tight font-stretch-expanded">
                          {store.name}
                        </span>
                        {store.description && (
                          <span className="text-sm text-muted-foreground">
                            {store.description}
                          </span>
                        )}
                      </div>
                      <ul className="flex flex-col divide-y border-y">
                        {products.map((product) => (
                          <li
                            key={product.id}
                            className="flex items-baseline justify-between gap-4 py-2.5 text-sm"
                          >
                            <span className="truncate">{product.name}</span>
                            <span className="shrink-0 font-medium tabular-nums">
                              {product.isSoldOut
                                ? t("store.soldOut")
                                : t("store.from", {
                                    price: formatPrice(
                                      product.price,
                                      store.currency,
                                      locale,
                                    ),
                                  })}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <section aria-labelledby="how-it-works" className="border-t bg-card/60">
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
