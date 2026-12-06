import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";

import type { Locale } from "@/lib/locales";
import type { Storefront } from "@/lib/storefront";

import { StoreMark } from "@/components/store-mark";
import { getLanguageName } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";

interface StoreHeaderProps {
  storefront: Storefront;
  alternates: Partial<Record<Locale, string>>;
}

export function StoreHeader({ storefront, alternates }: StoreHeaderProps) {
  const t = getTranslator(storefront.locale);
  const { store } = storefront;

  return (
    <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
        <Link
          href={storefront.href()}
          className="flex items-center gap-2.5 rounded-md text-lg font-extrabold tracking-tight font-stretch-expanded focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <StoreMark name={store.name} seed={store.slug} />
          {store.name}
        </Link>
        {Object.keys(alternates).length > 1 ? (
          <nav aria-label={t("store.language")}>
            <ul className="flex gap-0.5 rounded-lg bg-muted p-0.5 text-sm">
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
      </div>
    </header>
  );
}
