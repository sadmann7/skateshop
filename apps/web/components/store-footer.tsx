import Link from "next/link";

import type { Locale } from "@/lib/locales";
import type { Storefront } from "@/lib/storefront";

import { LogoMark } from "@/components/logo-mark";
import { StoreMark } from "@/components/store-mark";
import { getLanguageName } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { getSiteUrl } from "@/lib/site";

interface StoreFooterProps {
  storefront: Storefront;
  alternates: Partial<Record<Locale, string>>;
}

export function StoreFooter({ storefront, alternates }: StoreFooterProps) {
  const t = getTranslator(storefront.locale);
  const { store } = storefront;
  const languages = storefront.locales.flatMap((locale) => {
    const href = alternates[locale];
    return href ? [{ locale, href }] : [];
  });

  return (
    <footer className="mt-auto border-t bg-card/60">
      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-8 sm:flex-row">
          <div className="flex max-w-sm flex-col gap-3">
            <Link
              href={storefront.href()}
              className="flex items-center gap-2.5 self-start rounded-md font-extrabold tracking-tight font-stretch-expanded focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <StoreMark name={store.name} seed={store.slug} />
              {store.name}
            </Link>
            {store.description ? (
              <p className="text-sm text-pretty text-muted-foreground">
                {store.description}
              </p>
            ) : null}
          </div>
          {languages.length > 1 ? (
            <nav
              aria-label={t("store.language")}
              className="flex flex-col gap-3 text-sm"
            >
              <h2 className="font-medium">{t("store.language")}</h2>
              <ul className="flex flex-col gap-2">
                {languages.map(({ locale, href }) => (
                  <li key={locale}>
                    <Link
                      href={href}
                      hrefLang={locale}
                      lang={locale}
                      aria-current={
                        locale === storefront.locale ? "page" : undefined
                      }
                      className="text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:text-foreground"
                    >
                      {getLanguageName(locale)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-6 text-sm text-muted-foreground">
          <p>
            © {new Date().getFullYear()} <bdi>{store.name}</bdi>
          </p>
          <a
            href={getSiteUrl().href}
            className="flex items-center gap-2 transition-colors hover:text-foreground"
          >
            <LogoMark className="size-4.5" />
            {t("store.poweredBy", { name: "Skateshop" })}
          </a>
        </div>
      </div>
    </footer>
  );
}
