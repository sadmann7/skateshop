"use client";

import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import { CheckIcon } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import type { getTextLanguage, Locale } from "@/lib/locales";

import { getLanguageName } from "@/lib/format";
import { type LanguageLink, withSearch } from "@/lib/language-links";

interface StoreMobileMenuProps {
  homeHref: string;
  menuLabel: string;
  allProductsLabel: string;
  collectionsLabel: string;
  collections: {
    id: string;
    name: string;
    href: string;
    textLanguage: ReturnType<typeof getTextLanguage>;
  }[];
  languageLabel: string;
  locale: Locale;
  links: LanguageLink[];
}

export function StoreMobileMenu(props: StoreMobileMenuProps) {
  return (
    <Suspense fallback={<StoreMobileMenuInner {...props} search="" />}>
      <StoreMobileMenuWithSearch {...props} />
    </Suspense>
  );
}

function StoreMobileMenuWithSearch(props: StoreMobileMenuProps) {
  const search = useSearchParams().toString();
  return <StoreMobileMenuInner {...props} search={search} />;
}

function StoreMobileMenuInner({
  homeHref,
  menuLabel,
  allProductsLabel,
  collectionsLabel,
  collections,
  languageLabel,
  locale,
  links,
  search,
}: StoreMobileMenuProps & { search: string }) {
  return (
    <Menu>
      <MenuTrigger
        aria-label={menuLabel}
        className="-ms-2.5 inline-flex size-11 items-center justify-center rounded-(--s-radius-button) text-(--s-header-fg) transition-colors hover:bg-(--s-header-hover) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none md:hidden"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          className="size-5"
        >
          <path d="M3 6h14M3 10h14M3 14h14" />
        </svg>
      </MenuTrigger>
      <MenuContent
        align="start"
        sideOffset={4}
        className="min-w-48 rounded-(--s-radius-menu) bg-(--s-background) p-1 text-(--s-foreground) shadow-(--s-menu-shadow)"
      >
        <MenuGroup>
          <MenuItem
            render={<Link href={homeHref} />}
            className="h-8 rounded-(--s-radius-badge) px-2.5 py-0 text-[13px]/5 text-(--s-foreground) focus:bg-(--s-tile) data-highlighted:bg-(--s-tile)"
          >
            {allProductsLabel}
          </MenuItem>
        </MenuGroup>
        {collections.length > 0 ? (
          <>
            <MenuSeparator className="my-1 bg-(--s-line)" />
            <MenuGroup>
              <MenuGroupLabel className="px-2.5 pt-1.5 pb-1 text-xs/4 font-normal text-(--s-soft)">
                {collectionsLabel}
              </MenuGroupLabel>
              {collections.map((collection) => (
                <MenuItem
                  key={collection.id}
                  render={<Link href={collection.href} />}
                  className="h-8 rounded-(--s-radius-badge) px-2.5 py-0 text-[13px]/5 text-(--s-foreground) focus:bg-(--s-tile) data-highlighted:bg-(--s-tile)"
                >
                  <span {...collection.textLanguage}>{collection.name}</span>
                </MenuItem>
              ))}
            </MenuGroup>
          </>
        ) : null}
        {links.length > 1 ? (
          <>
            <MenuSeparator className="my-1 bg-(--s-line)" />
            <MenuGroup>
              <MenuGroupLabel className="px-2.5 pt-1.5 pb-1 text-xs/4 font-normal text-(--s-soft)">
                {languageLabel}
              </MenuGroupLabel>
              {links.map((item) => {
                const isCurrent = item.locale === locale;
                return (
                  <MenuItem
                    key={item.locale}
                    closeOnSelect
                    render={
                      <a
                        href={withSearch(item.href, search)}
                        hrefLang={item.locale}
                        lang={item.locale}
                        aria-current={isCurrent ? "page" : undefined}
                      />
                    }
                    className="h-8 justify-between rounded-(--s-radius-badge) px-2.5 py-0 text-[13px]/5 text-(--s-foreground) focus:bg-(--s-tile) data-highlighted:bg-(--s-tile)"
                  >
                    <span className={isCurrent ? "font-medium" : undefined}>
                      {getLanguageName(item.locale)}
                    </span>
                    {isCurrent ? (
                      <CheckIcon
                        aria-hidden="true"
                        className="size-3.5 text-(--s-foreground)"
                      />
                    ) : null}
                  </MenuItem>
                );
              })}
            </MenuGroup>
          </>
        ) : null}
      </MenuContent>
    </Menu>
  );
}
