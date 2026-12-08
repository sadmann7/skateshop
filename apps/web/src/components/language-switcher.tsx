"use client";

import {
  Menu,
  MenuContent,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import { CheckIcon, ChevronDownIcon, GlobeIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import type { Locale } from "@/lib/locales";

import { getLanguageName } from "@/lib/format";
import { type LanguageLink, withSearch } from "@/lib/language-links";

interface LanguageSwitcherProps {
  label: string;
  locale: Locale;
  links: LanguageLink[];
}

export function LanguageSwitcher(props: LanguageSwitcherProps) {
  if (props.links.length < 2) return null;

  return (
    <Suspense fallback={<LanguageMenu {...props} search="" />}>
      <LanguageMenuWithSearch {...props} />
    </Suspense>
  );
}

function LanguageMenuWithSearch(props: LanguageSwitcherProps) {
  const search = useSearchParams().toString();
  return <LanguageMenu {...props} search={search} />;
}

function LanguageMenu({
  label,
  locale,
  links,
  search,
}: LanguageSwitcherProps & { search: string }) {
  return (
    <Menu>
      <MenuTrigger className="s-ui -ms-2 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-(--s-radius-button) px-2 text-xs/5 text-(--s-header-muted) transition-colors hover:bg-(--s-header-hover) hover:text-(--s-header-fg) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--s-header-bg) focus-visible:outline-none rtl:text-[13px]/5 data-open:bg-(--s-header-hover) data-open:text-(--s-header-fg)">
        <GlobeIcon
          aria-hidden="true"
          className="size-3.5 shrink-0 text-(--s-header-soft)"
        />
        <span className="sr-only">{label}: </span>
        <span lang={locale}>{getLanguageName(locale)}</span>
        <ChevronDownIcon
          aria-hidden="true"
          className="size-3 shrink-0 text-(--s-header-soft)"
        />
      </MenuTrigger>
      <MenuContent
        keepMounted
        align="start"
        sideOffset={4}
        className="min-w-44 rounded-(--s-radius-menu) bg-(--s-background) p-1 text-(--s-foreground) shadow-(--s-menu-shadow)"
      >
        <MenuRadioGroup value={locale}>
          {links.map((link) => (
            <MenuRadioItem
              key={link.locale}
              value={link.locale}
              label={getLanguageName(link.locale)}
              closeOnSelect
              render={
                <a
                  href={withSearch(link.href, search)}
                  hrefLang={link.locale}
                />
              }
              className="h-8 rounded-(--s-radius-badge) px-2.5 py-0 text-[13px]/5 text-(--s-foreground) focus:bg-(--s-tile) data-highlighted:bg-(--s-tile)"
            >
              <span
                lang={link.locale}
                className={link.locale === locale ? "font-medium" : undefined}
              >
                {getLanguageName(link.locale)}
              </span>
              {link.locale === locale ? (
                <CheckIcon
                  aria-hidden="true"
                  className="ms-auto size-3.5 text-(--s-foreground)"
                />
              ) : null}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
