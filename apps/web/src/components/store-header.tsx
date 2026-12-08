import { cn } from "@skateshop/ui/lib/utils";
import { SearchIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import type { Locale } from "@/lib/locales";

import { CartLink } from "@/components/cart-provider";
import { LanguageSwitcher } from "@/components/language-switcher";
import { StoreMobileMenu } from "@/components/store-mobile-menu";
import { getCartCount } from "@/lib/cart-cookie";
import { getTranslator } from "@/lib/i18n";
import { getLanguageLinks } from "@/lib/language-links";
import { getTextLanguage } from "@/lib/locales";
import { getStoreBrandInitial, hasStoreAccent } from "@/lib/store-branding";
import {
  collectionPath,
  getStoreCollections,
  searchPath,
  type Storefront,
} from "@/lib/storefront";

interface StoreHeaderProps {
  storefront: Storefront;
  alternates: Partial<Record<Locale, string>>;
}

export async function StoreHeader({
  storefront,
  alternates,
}: StoreHeaderProps) {
  const t = getTranslator(storefront.locale);
  const { store } = storefront;
  const collections = await getStoreCollections(store, storefront.locale);
  const initial = getStoreBrandInitial(store);
  const hasAccent = hasStoreAccent(store.accentColor);
  const hasBrandTile = Boolean(store.logo) || hasAccent;
  const languageLinks = getLanguageLinks(storefront.locales, alternates);

  return (
    <header className="sticky top-0 z-20 border-b border-(--s-line) bg-(--s-background)">
      <div className="mx-auto grid h-14 max-w-360 grid-cols-[minmax(2.75rem,auto)_minmax(0,1fr)_minmax(2.75rem,auto)] items-center gap-3 px-4 md:h-16 md:grid-cols-[minmax(max-content,1fr)_minmax(0,auto)_minmax(max-content,1fr)] md:gap-4 md:px-6 lg:px-12">
        <div className="flex items-center justify-start">
          <StoreMobileMenu
            homeHref={storefront.href()}
            menuLabel={t("store.menu")}
            allProductsLabel={t("store.allProducts")}
            collectionsLabel={t("store.collections")}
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
          />
          <div className="hidden md:block">
            <LanguageSwitcher
              label={t("store.language")}
              locale={storefront.locale}
              links={languageLinks}
            />
          </div>
        </div>

        <Link
          href={storefront.href()}
          className="inline-flex max-w-full min-w-0 items-center gap-2 justify-self-center rounded-(--s-radius-badge) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--s-background) focus-visible:outline-none md:gap-2.5"
        >
          {store.logo ? (
            <span className="relative size-6.5 shrink-0 overflow-hidden rounded-[6.5px] md:size-7 md:rounded-(--s-radius-button)">
              <Image
                src={store.logo}
                alt=""
                width={28}
                height={28}
                className="size-full object-cover"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-(--s-logo-edge)"
              />
            </span>
          ) : hasAccent ? (
            <span
              aria-hidden="true"
              style={{
                backgroundColor: "var(--store-accent)",
                color: "var(--store-accent-foreground)",
              }}
              className="flex size-6.5 shrink-0 items-center justify-center rounded-[6.5px] text-xs font-semibold shadow-(--s-logo-edge) md:size-7 md:rounded-(--s-radius-button) md:text-sm"
            >
              {initial}
            </span>
          ) : null}
          <span
            className={cn(
              "truncate text-[15px]/5 font-medium text-(--s-foreground) uppercase transition-colors hover:text-(--s-foreground) md:text-lg/5 md:tracking-normal md:text-(--s-body) rtl:tracking-normal",
              !hasBrandTile && "tracking-[0.02em]",
            )}
          >
            {store.name}
          </span>
        </Link>

        <div className="flex items-center justify-end gap-1 md:gap-6">
          <Link
            href={storefront.href(searchPath)}
            className="inline-flex h-11 min-w-11 items-center justify-center rounded-(--s-radius-button) text-(--s-foreground) transition-colors hover:text-(--s-foreground) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--s-background) focus-visible:outline-none md:h-auto md:min-w-0 md:text-xs/5 md:text-(--s-body) rtl:md:text-[13px]/5"
          >
            <SearchIcon
              aria-hidden="true"
              strokeWidth={1.5}
              className="size-5 md:hidden"
            />
            <span className="sr-only md:not-sr-only">{t("store.search")}</span>
          </Link>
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
