import Link from "next/link";

import { getTranslator } from "@/lib/i18n";
import { getTextLanguage } from "@/lib/locales";
import {
  getStoreNavigationData,
  getStorePolicyPages,
  giftCardsPath,
  pagePath,
  type Storefront,
} from "@/lib/storefront";

const policyLinkClass =
  "s-ui inline-block rounded-(--s-radius-badge) text-xs/4 text-(--s-soft) transition-colors hover:text-(--s-foreground) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none";

export async function StoreFooter({ storefront }: { storefront: Storefront }) {
  const t = getTranslator(storefront.locale);
  const { store } = storefront;
  const [navigation, policyPages] = await Promise.all([
    getStoreNavigationData(store, storefront.locale),
    getStorePolicyPages(store, storefront.locale),
  ]);
  const footerHrefs = new Set(
    navigation.footerColumns.flatMap((column) =>
      column.links.map((link) => link.href),
    ),
  );
  const policyLinks = policyPages
    .map((page) => ({ ...page, href: pagePath(page.slug) }))
    .filter((page) => !footerHrefs.has(page.href));
  const hasGiftCardLink = store.hasGiftCards && !footerHrefs.has(giftCardsPath);
  const policyNav =
    policyLinks.length > 0 || hasGiftCardLink ? (
      <nav aria-label={t("store.policies")}>
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs/4">
          {hasGiftCardLink ? (
            <li>
              <Link
                href={storefront.href(giftCardsPath)}
                className={policyLinkClass}
              >
                {t("store.giftCards")}
              </Link>
            </li>
          ) : null}
          {policyLinks.map((page) => (
            <li key={page.kind}>
              <Link
                href={storefront.href(page.href)}
                className={policyLinkClass}
              >
                <span {...getTextLanguage(page.locale, storefront.locale)}>
                  {page.title}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    ) : null;
  const hasFooterContent =
    navigation.footerColumns.length > 0 || navigation.socialLinks.length > 0;
  const currencyCode = store.currency.toUpperCase();

  if (!hasFooterContent) {
    return (
      <footer className="border-t border-(--s-line) bg-(--s-subtle)">
        <div className="mx-auto flex max-w-360 flex-col gap-1.5 px-4 py-6 md:flex-row md:items-center md:justify-between md:gap-4 md:px-6 md:py-8 lg:px-12">
          <div className="flex flex-col gap-1.5 md:flex-row md:flex-wrap md:items-center md:gap-x-6">
            <span className="font-(family-name:--s-footer-name-font) text-xs/4 font-medium wrap-anywhere text-(--s-foreground) [text-transform:var(--s-footer-name-case)] md:text-xs/5">
              {store.name}
            </span>
            {policyNav}
          </div>
          <span className="s-ui text-xs/4 text-(--s-soft) md:text-xs/5">
            {t("store.runsOn")}
          </span>
        </div>
      </footer>
    );
  }

  return (
    <footer className="border-t border-(--s-line) bg-(--s-subtle)">
      <div className="mx-auto flex max-w-360 flex-col gap-8 px-4 pt-8 pb-6 md:gap-10 md:px-6 md:pt-12 md:pb-7 lg:px-12">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between md:gap-12">
          <div className="flex flex-col gap-3 md:w-80 md:shrink-0">
            <span className="font-(family-name:--s-footer-name-font) text-[13px]/5 font-medium wrap-anywhere text-(--s-foreground) [text-transform:var(--s-footer-name-case)]">
              {store.name}
            </span>
            {store.description ? (
              <p className="text-sm/5.5 text-pretty text-(--s-soft)">
                {store.description}
              </p>
            ) : null}
            {navigation.socialLinks.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {navigation.socialLinks.map((social) => (
                  <a
                    key={social.platform}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${social.shortLabel}, ${social.label}`}
                    className="s-ui inline-flex size-8 items-center justify-center rounded-(--s-radius-button) text-[11px]/4 font-semibold text-(--s-foreground) shadow-(--s-panel-ring) transition-colors hover:bg-(--s-tile) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
                  >
                    <span aria-hidden="true">{social.shortLabel}</span>
                  </a>
                ))}
              </div>
            ) : null}
          </div>

          {navigation.footerColumns.length > 0 ? (
            <div className="grid grid-cols-2 gap-6 min-[360px]:grid-cols-3 md:flex md:flex-wrap md:gap-6 lg:gap-8">
              {navigation.footerColumns.map((column, index) => (
                <div
                  key={`${column.heading}-${index}`}
                  className="flex min-w-0 flex-col gap-2.5 md:w-45 md:shrink-0"
                >
                  <p
                    {...getTextLanguage(
                      column.headingLocale,
                      storefront.locale,
                    )}
                    className="s-ui text-[13px]/5 text-(--s-soft)"
                  >
                    {column.heading}
                  </p>
                  <ul className="flex flex-col gap-2.5">
                    {column.links.map((link) => {
                      const href = link.isExternal
                        ? link.href
                        : storefront.href(link.href);
                      const textLang = getTextLanguage(
                        link.labelLocale,
                        storefront.locale,
                      );
                      const linkClass =
                        "s-ui inline-block rounded-(--s-radius-badge) text-sm/5 text-(--s-foreground) transition-colors hover:text-(--s-soft) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none";

                      return (
                        <li key={link.id}>
                          {link.isExternal ? (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={linkClass}
                            >
                              <span {...textLang}>{link.label}</span>
                            </a>
                          ) : (
                            <Link href={href} className={linkClass}>
                              <span {...textLang}>{link.label}</span>
                            </Link>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5 border-t border-(--s-line) pt-5 md:flex-row md:items-center md:justify-between md:gap-4">
          <div className="flex flex-col gap-1.5 md:flex-row md:flex-wrap md:items-center md:gap-x-6">
            <p className="s-ui text-xs/4 text-(--s-soft)">
              <bdi dir="ltr">
                © {navigation.year} {store.name}
              </bdi>{" "}
              · {t("store.pricesIn", { currency: currencyCode })}
            </p>
            {policyNav}
          </div>
          <p className="s-ui text-xs/4 text-(--s-soft)">{t("store.runsOn")}</p>
        </div>
      </div>
    </footer>
  );
}
