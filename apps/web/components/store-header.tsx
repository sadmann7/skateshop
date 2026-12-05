import Link from "next/link";

import type { Locale } from "@/lib/locales";
import type { Storefront } from "@/lib/storefront";

import { getLanguageName } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";

interface StoreHeaderProps {
  storefront: Storefront;
  alternates: Partial<Record<Locale, string>>;
}

export function StoreHeader({ storefront, alternates }: StoreHeaderProps) {
  const t = getTranslator(storefront.locale);

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b px-6 py-4">
      <Link href={storefront.href()} className="font-semibold tracking-tight">
        {storefront.store.name}
      </Link>
      {Object.keys(alternates).length > 1 ? (
        <nav aria-label={t("store.language")}>
          <ul className="flex gap-3 text-sm">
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
                    className={
                      isCurrent
                        ? "font-medium"
                        : "text-muted-foreground hover:text-foreground"
                    }
                  >
                    {getLanguageName(locale)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
