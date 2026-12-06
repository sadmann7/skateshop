import { cn } from "@skateshop/ui/lib/utils";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import type { Locale } from "@/lib/locales";
import type { Storefront } from "@/lib/storefront";

import { CartLink } from "@/components/cart-provider";
import { getCartCount } from "@/lib/cart-cookie";
import { getLanguageName } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { getStoreBrandInitial } from "@/lib/store-branding";

interface StoreHeaderProps {
  storefront: Storefront;
  alternates: Partial<Record<Locale, string>>;
}

export function StoreHeader({ storefront, alternates }: StoreHeaderProps) {
  const t = getTranslator(storefront.locale);
  const { store } = storefront;
  const initial = getStoreBrandInitial(store);
  const hasLanguageRow = storefront.locales.length > 2;

  return (
    <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 sm:min-h-16 sm:px-10">
        <Link
          href={storefront.href()}
          className="flex min-w-0 items-center gap-2.5 rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {store.logo ? (
            <Image
              src={store.logo}
              alt=""
              width={32}
              height={32}
              className="size-7 shrink-0 rounded-[7px] object-cover sm:size-8 sm:rounded-lg"
            />
          ) : (
            <span
              aria-hidden="true"
              style={{
                backgroundColor: "var(--store-accent)",
                color: "var(--store-accent-foreground)",
              }}
              className="flex size-7 shrink-0 items-center justify-center rounded-[7px] text-sm font-extrabold sm:size-8 sm:rounded-lg sm:text-base"
            >
              {initial}
            </span>
          )}
          <span className="truncate text-base font-bold tracking-[-0.03em] sm:text-[17px] rtl:tracking-normal">
            {store.name}
          </span>
        </Link>
        {Object.keys(alternates).length > 1 ? (
          <nav
            aria-label={t("store.language")}
            className={cn(
              "ms-auto",
              hasLanguageRow &&
                "order-last basis-full pb-1 sm:order-none sm:basis-auto sm:pb-0",
            )}
          >
            <ul className="flex items-center gap-3 text-sm">
              {storefront.locales.map((locale) => {
                const href = alternates[locale];
                if (!href) return null;
                const isCurrent = locale === storefront.locale;

                return (
                  <li key={locale}>
                    <Link
                      href={href}
                      hrefLang={locale}
                      lang={locale}
                      aria-current={isCurrent ? "page" : undefined}
                      className={cn(
                        "rounded-sm py-1 transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                        isCurrent
                          ? "font-medium text-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {getLanguageName(locale)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : null}
        <Suspense
          fallback={
            <CartLink
              href={storefront.href("/cart")}
              label={t("cart.label")}
              count={0}
            />
          }
        >
          <StoreCartLink storefront={storefront} label={t("cart.label")} />
        </Suspense>
      </div>
    </header>
  );
}

async function StoreCartLink({
  storefront,
  label,
}: {
  storefront: Storefront;
  label: string;
}) {
  const count = await getCartCount(storefront.store.id);
  return (
    <CartLink href={storefront.href("/cart")} label={label} count={count} />
  );
}
