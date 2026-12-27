"use client";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@skateshop/ui/components/dialog";
import { cn } from "@skateshop/ui/lib/utils";
import { ChevronRightIcon, XIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import type { HeaderNavLink } from "@/components/store-header-nav";

import { getLanguageName } from "@/lib/format";
import { rememberLanguageChoice } from "@/lib/language-choice";
import { type LanguageLink, withSearch } from "@/lib/language-links";
import {
  getNameDirection,
  type getTextLanguage,
  type Locale,
} from "@/lib/locales";

interface StoreMobileMenuProps {
  storeName: string;
  storeLogo: string | null;
  storeInitial: string;
  hasAccent: boolean;
  runsOnLabel: string;
  homeHref: string;
  menuLabel: string;
  closeMenuLabel: string;
  allProductsLabel: string;
  collectionsLabel: string;
  navLinks: HeaderNavLink[];
  collections: {
    id: string;
    name: string;
    href: string;
    textLanguage: ReturnType<typeof getTextLanguage>;
  }[];
  languageLabel: string;
  locale: Locale;
  links: LanguageLink[];
  storeSlug: string;
}

export function StoreMobileMenu(props: StoreMobileMenuProps) {
  return (
    <Suspense
      fallback={<StoreMobileMenuInner {...props} search="" pathname="" />}
    >
      <StoreMobileMenuWithRouter {...props} />
    </Suspense>
  );
}

function StoreMobileMenuWithRouter(props: StoreMobileMenuProps) {
  const search = useSearchParams().toString();
  const pathname = usePathname();
  return (
    <StoreMobileMenuInner
      key={pathname}
      {...props}
      search={search}
      pathname={pathname}
    />
  );
}

function normalizePath(value: string) {
  if (value.length > 1 && value.endsWith("/")) return value.slice(0, -1);
  return value;
}

function StoreMobileMenuInner({
  storeName,
  storeLogo,
  storeInitial,
  hasAccent,
  runsOnLabel,
  homeHref,
  menuLabel,
  closeMenuLabel,
  allProductsLabel,
  collectionsLabel,
  navLinks,
  collections,
  languageLabel,
  locale,
  links,
  storeSlug,
  search,
  pathname,
}: StoreMobileMenuProps & { search: string; pathname: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const currentPath = normalizePath(pathname);

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 64rem)");
    function onChange(event: MediaQueryListEvent) {
      if (event.matches) setIsOpen(false);
    }
    desktopQuery.addEventListener("change", onChange);
    return () => desktopQuery.removeEventListener("change", onChange);
  }, []);

  const primaryLinks: HeaderNavLink[] =
    navLinks.length > 0
      ? navLinks
      : [
          {
            id: "all-products",
            label: allProductsLabel,
            href: homeHref,
            isExternal: false,
            textLanguage: {},
          },
        ];

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger
        aria-label={menuLabel}
        className="-ms-2.5 inline-flex size-11 items-center justify-center rounded-(--s-radius-button) text-(--s-header-fg) transition-colors hover:bg-(--s-header-hover) focus-visible:ring-2 focus-visible:ring-(--s-header-ring) focus-visible:outline-none lg:hidden lg:group-has-data-overflow/header:inline-flex"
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
      </DialogTrigger>
      <DialogContent className="fixed inset-0 flex h-dvh w-full flex-col bg-(--s-background) text-(--s-foreground)">
        <DialogTitle className="sr-only">
          {storeName} {menuLabel}
        </DialogTitle>
        <div className="grid h-14 shrink-0 grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-3 border-b border-(--s-line) px-4">
          <DialogClose
            aria-label={closeMenuLabel}
            className="-ms-2.5 inline-flex size-11 items-center justify-center rounded-(--s-radius-button) text-(--s-foreground) transition-colors hover:bg-(--s-tile) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
          >
            <XIcon aria-hidden="true" className="size-5" />
          </DialogClose>
          <Link
            href={homeHref}
            onClick={() => setIsOpen(false)}
            className="inline-flex max-w-full min-w-0 items-center gap-2 justify-self-center rounded-(--s-radius-badge) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
          >
            {storeLogo ? (
              <span className="relative size-7 shrink-0 overflow-hidden rounded-[7px]">
                <Image
                  src={storeLogo}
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
                className="flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-(--store-accent) text-xs font-semibold text-(--store-accent-foreground) shadow-(--s-logo-edge)"
              >
                {storeInitial}
              </span>
            ) : null}
            <span
              dir={getNameDirection(storeName)}
              className="s-wordmark truncate text-base/6 text-(--s-foreground)"
            >
              {storeName}
            </span>
          </Link>
          <span aria-hidden="true" />
        </div>

        <div className="flex flex-1 flex-col gap-7 overflow-y-auto px-4 pt-2 pb-8">
          <nav aria-label={menuLabel} className="flex flex-col">
            {primaryLinks.map((item) => {
              const isCurrent =
                !item.isExternal &&
                currentPath !== "" &&
                currentPath === normalizePath(item.href);
              const rowClass =
                "flex h-13 items-center justify-between gap-3 border-b border-(--s-line) text-[17px]/6 font-medium text-(--s-foreground) transition-colors hover:text-(--s-body) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none";
              if (item.isExternal) {
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setIsOpen(false)}
                    className={rowClass}
                  >
                    <span
                      {...item.textLanguage}
                      dir={getNameDirection(item.label)}
                      className="truncate"
                    >
                      {item.label}
                    </span>
                    <ChevronRightIcon
                      aria-hidden="true"
                      className="size-4 shrink-0 text-(--s-soft) rtl:rotate-180"
                    />
                  </a>
                );
              }
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={isCurrent ? "page" : undefined}
                  onClick={() => setIsOpen(false)}
                  className={cn(
                    rowClass,
                    isCurrent && "font-semibold text-(--s-foreground)",
                  )}
                >
                  <span
                    {...item.textLanguage}
                    dir={getNameDirection(item.label)}
                    className="truncate"
                  >
                    {item.label}
                  </span>
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-(--s-soft) rtl:rotate-180"
                  />
                </Link>
              );
            })}
          </nav>

          {collections.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="s-ui text-[13px]/5 text-(--s-soft)">
                {collectionsLabel}
              </p>
              <div className="flex flex-wrap gap-2">
                {collections.map((collection) => (
                  <Link
                    key={collection.id}
                    href={collection.href}
                    onClick={() => setIsOpen(false)}
                    className="s-ui inline-flex h-8 items-center rounded-(--s-radius-button) px-3 text-[13px]/5 font-medium text-(--s-foreground) shadow-[inset_0_0_0_1px_var(--s-control-line)] transition-colors hover:bg-(--s-tile) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
                  >
                    <span {...collection.textLanguage}>{collection.name}</span>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          {links.length > 1 ? (
            <div className="flex flex-col gap-2.5">
              <p className="s-ui text-[13px]/5 text-(--s-soft)">
                {languageLabel}
              </p>
              <div className="flex flex-wrap gap-2">
                {links.map((item) => {
                  const isCurrent = item.locale === locale;
                  return (
                    <a
                      key={item.locale}
                      href={withSearch(item.href, search)}
                      hrefLang={item.locale}
                      lang={item.locale}
                      aria-current={isCurrent ? "page" : undefined}
                      onClick={() => {
                        rememberLanguageChoice(storeSlug);
                        setIsOpen(false);
                      }}
                      className={cn(
                        "s-ui inline-flex h-8 items-center rounded-(--s-radius-button) px-3 text-[13px]/5 font-medium transition-colors focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none",
                        isCurrent
                          ? "bg-(--s-action) text-(--s-action-foreground)"
                          : "text-(--s-foreground) shadow-[inset_0_0_0_1px_var(--s-control-line)] hover:bg-(--s-tile)",
                      )}
                    >
                      {getLanguageName(item.locale)}
                    </a>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5 border-t border-(--s-line) px-4 py-6">
          <span className="font-(family-name:--s-footer-name-font) text-[13px]/5 font-medium text-(--s-foreground) [text-transform:var(--s-footer-name-case)]">
            {storeName}
          </span>
          <span className="s-ui text-xs/4 text-(--s-soft)">{runsOnLabel}</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
