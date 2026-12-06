import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";
import { Suspense } from "react";

import type { Locale } from "@/lib/locales";
import type { Storefront } from "@/lib/storefront";

import { CartLink } from "@/components/cart-provider";
import { getCartCount } from "@/lib/cart-cookie";
import { getLanguageName } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";

interface StoreHeaderProps {
  storefront: Storefront;
  alternates: Partial<Record<Locale, string>>;
}

export function StoreHeader({ storefront, alternates }: StoreHeaderProps) {
  const t = getTranslator(storefront.locale);

  return (
    <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
        <Link
          href={storefront.href()}
          className="rounded-sm text-lg font-extrabold tracking-tight font-stretch-expanded focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {storefront.store.name}
        </Link>
        {Object.keys(alternates).length > 1 ? (
          <nav
            aria-label={t("store.language")}
            className="order-last flex basis-full sm:order-none sm:ms-auto sm:basis-auto"
          >
            <ul className="flex gap-1 rounded-lg bg-muted p-1 text-sm">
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
                        "block rounded-md px-2.5 py-1 font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                        isCurrent
                          ? "bg-card text-foreground shadow-xs"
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
