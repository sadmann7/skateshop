import Image from "next/image";
import Link from "next/link";
import { type ComponentProps, Suspense } from "react";

import type { Locale } from "@/lib/locales";

import { CartSheet } from "@/app/s/[slug]/[locale]/cart/cart-sheet";
import { getCartViewData } from "@/app/s/[slug]/[locale]/cart/cart-view-data";
import { CartLink } from "@/components/cart-provider";
import { LanguagePrompt } from "@/components/language-prompt";
import { LanguageSwitcher } from "@/components/language-switcher";
import {
  type HeaderNavLink,
  StoreHeaderNav,
} from "@/components/store-header-nav";
import { StoreMobileMenu } from "@/components/store-mobile-menu";
import { StoreSearch } from "@/components/store-search";
import { accountPath } from "@/lib/buyer-account";
import { getCartCount } from "@/lib/cart-cookie";
import { getTranslator, messages } from "@/lib/i18n";
import { getLanguageLinks } from "@/lib/language-links";
import { getDirection, getNameDirection, getTextLanguage } from "@/lib/locales";
import { getStoreBrandInitial, hasStoreAccent } from "@/lib/store-branding";
import {
  collectionPath,
  getStoreCollections,
  getStoreNavigationData,
  searchPath,
  type Storefront,
} from "@/lib/storefront";

interface StoreHeaderProps {
  storefront: Storefront;
  alternates: Partial<Record<Locale, string>>;
  hasCartSheet?: boolean;
  hasLanguagePrompt?: boolean;
  isLanguagePromptUnderHeader?: boolean;
}

export async function StoreHeader({
  storefront,
  alternates,
  hasCartSheet = true,
  hasLanguagePrompt = true,
  isLanguagePromptUnderHeader,
}: StoreHeaderProps) {
  const t = getTranslator(storefront.locale);
  const { store } = storefront;
  const [collections, navigation] = await Promise.all([
    getStoreCollections(store, storefront.locale),
    getStoreNavigationData(store, storefront.locale),
  ]);
  const initial = getStoreBrandInitial(store);
  const hasAccent = hasStoreAccent(store.accentColor);
  const languageLinks = getLanguageLinks(storefront.locales, alternates);

  const navLinks: HeaderNavLink[] = navigation.headerLinks.map((link) => ({
    id: link.id,
    label: link.label,
    href: link.isExternal ? link.href : storefront.href(link.href),
    isExternal: link.isExternal,
    textLanguage: getTextLanguage(link.labelLocale, storefront.locale),
  }));

  const storeMessages = messages[storefront.locale].store;

  const cartProps = {
    href: storefront.href("/cart"),
    locale: storefront.locale,
    label: t("cart.label"),
    labelWithCount: messages[storefront.locale].cart.labelWithCount,
  };

  return (
    <>
      <header className="group/header @container/header sticky top-0 z-20 border-b border-(--s-header-line) bg-(--s-header-bg)">
        <div className="mx-auto flex h-14 max-w-360 items-center gap-2 px-4 md:h-16 md:px-6 lg:gap-8 lg:px-12 @max-[18rem]/header:gap-1 @max-[18rem]/header:px-3">
          <StoreMobileMenu
            storeName={store.name}
            storeLogo={store.logo}
            storeInitial={initial}
            hasAccent={hasAccent}
            runsOnLabel={t("store.runsOn")}
            homeHref={storefront.href()}
            menuLabel={t("store.menu")}
            closeMenuLabel={t("store.closeMenu")}
            allProductsLabel={t("store.allProducts")}
            collectionsLabel={t("store.collections")}
            navLinks={navLinks}
            collections={collections.map((collection) => ({
              id: collection.id,
              name: collection.name,
              href: storefront.href(collectionPath(collection.slug)),
              textLanguage: getTextLanguage(
                collection.locale,
                storefront.locale,
              ),
            }))}
            languageLabel={t("store.language")}
            locale={storefront.locale}
            links={languageLinks}
            storeSlug={store.slug}
          />

          <Link
            href={storefront.href()}
            className="inline-flex min-w-0 shrink items-center gap-2 rounded-(--s-radius-badge) focus-visible:ring-2 focus-visible:ring-(--s-header-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--s-header-bg) focus-visible:outline-none md:gap-2.5 lg:max-w-72 lg:shrink-0"
          >
            {store.logo ? (
              <span className="relative size-6.5 shrink-0 overflow-hidden rounded-[6.5px] md:size-7 md:rounded-[8px] @max-[18rem]/header:hidden">
                <Image
                  src={store.logo}
                  alt=""
                  width={28}
                  height={28}
                  className="size-full object-cover"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-(--s-header-logo-edge)"
                />
              </span>
            ) : hasAccent ? (
              <span
                aria-hidden="true"
                className="flex size-6.5 shrink-0 items-center justify-center rounded-[6.5px] bg-(--s-brand-tile-bg) text-xs font-semibold text-(--s-brand-tile-fg) shadow-(--s-header-logo-edge) md:size-7 md:rounded-[8px] md:text-sm @max-[18rem]/header:hidden"
              >
                {initial}
              </span>
            ) : null}
            <span
              dir={getNameDirection(store.name)}
              className="s-wordmark truncate text-[15px]/5 text-(--s-header-fg) md:text-lg/5 @max-[18rem]/header:line-clamp-2 @max-[18rem]/header:wrap-break-word @max-[18rem]/header:whitespace-normal rtl:@max-[18rem]/header:text-right"
            >
              {store.name}
            </span>
          </Link>

          <StoreHeaderNav label={t("store.navigation")} links={navLinks} />

          <div className="ms-auto -me-2.5 flex shrink-0 items-center gap-0.5 md:gap-1">
            {languageLinks.length > 1 ? (
              <div className="me-1 hidden lg:block">
                <LanguageSwitcher
                  label={t("store.language")}
                  locale={storefront.locale}
                  links={languageLinks}
                  storeSlug={store.slug}
                />
              </div>
            ) : null}
            <StoreSearch
              suggestionsUrl={storefront.href("/meta/search")}
              searchHref={storefront.href(searchPath)}
              labels={{
                trigger: t("store.search"),
                input: t("store.searchLabel"),
                placeholder: t("store.searchPlaceholder"),
                close: t("store.closeSearch"),
                products: t("store.searchProducts"),
                seeAll: storeMessages.searchSeeAll,
                prompt: t("store.searchPrompt"),
                loading: t("store.searchLoading"),
                noResults: storeMessages.searchNoResults,
                error: t("store.searchError"),
                resultsOne: storeMessages.searchResultsOne,
                resultsMany: storeMessages.searchResultsMany,
                fromLabel: t("store.fromLabel"),
              }}
            />
            <Link
              href={storefront.href(accountPath)}
              aria-label={t("account.link")}
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-(--s-radius-button) text-(--s-header-fg) transition-colors hover:bg-(--s-header-hover) focus-visible:ring-2 focus-visible:ring-(--s-header-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--s-header-bg) focus-visible:outline-none"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                className="size-5 shrink-0"
              >
                <circle cx="10" cy="7" r="3" />
                <path strokeLinecap="round" d="M4.5 16.5a5.5 5.5 0 0 1 11 0" />
              </svg>
            </Link>
            <Suspense
              fallback={<CartLink {...cartProps} count={0} isPlaceholder />}
            >
              <StoreCartLink storeId={store.id} {...cartProps} />
            </Suspense>
            {hasCartSheet ? (
              <Suspense>
                <StoreCartSheet storefront={storefront} />
              </Suspense>
            ) : null}
          </div>
        </div>
      </header>
      {hasLanguagePrompt && languageLinks.length > 1 ? (
        <LanguagePrompt
          storeSlug={store.slug}
          locale={storefront.locale}
          isUnderHeader={isLanguagePromptUnderHeader}
          options={languageLinks.map((link) => ({
            ...link,
            label: messages[link.locale].store.languagePrompt,
            dismissLabel: messages[link.locale].store.languagePromptDismiss,
          }))}
        />
      ) : null}
    </>
  );
}

async function StoreCartLink({
  storeId,
  ...props
}: Omit<ComponentProps<typeof CartLink>, "count"> & {
  storeId: string;
}) {
  const count = await getCartCount(storeId);
  return <CartLink {...props} count={count} />;
}

async function StoreCartSheet({ storefront }: { storefront: Storefront }) {
  const t = getTranslator(storefront.locale);
  const data = await getCartViewData(storefront, storefront.locale);
  return (
    <CartSheet
      data={data}
      isRtl={getDirection(storefront.locale) === "rtl"}
      cartHref={storefront.href("/cart")}
      labels={{
        title: t("cart.title"),
        close: t("cart.closeSheet"),
        view: t("cart.view"),
        added: t("cart.added"),
      }}
    />
  );
}
