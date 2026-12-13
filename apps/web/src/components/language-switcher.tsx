"use client";

import {
  Menu,
  MenuContent,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import type { Locale } from "@/lib/locales";

import { getLanguageName } from "@/lib/format";
import { rememberLanguageChoice } from "@/lib/language-choice";
import { type LanguageLink, withSearch } from "@/lib/language-links";

interface LanguageSwitcherProps {
  label: string;
  locale: Locale;
  links: LanguageLink[];
  storeSlug: string;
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
  storeSlug,
  search,
}: LanguageSwitcherProps & { search: string }) {
  return (
    <Menu>
      <MenuTrigger className="s-ui group/language inline-flex h-10 shrink-0 items-center gap-1 rounded-(--s-radius-button) px-2.5 text-[13px]/5 font-medium text-(--s-header-fg) transition-colors hover:bg-(--s-header-hover) focus-visible:ring-2 focus-visible:ring-(--s-header-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--s-header-bg) focus-visible:outline-none data-open:bg-(--s-header-hover)">
        <span className="sr-only">
          {label}: <span lang={locale}>{getLanguageName(locale)}</span>{" "}
        </span>
        <span>{locale.toUpperCase()}</span>
        <ChevronDownIcon
          aria-hidden="true"
          strokeWidth={1.5}
          className="size-4 shrink-0 transition-transform group-data-open/language:rotate-180 motion-reduce:transition-none"
        />
      </MenuTrigger>
      <MenuContent
        keepMounted
        align="end"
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
                  onClick={() => rememberLanguageChoice(storeSlug)}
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
              <MenuItemIndicator className="[&_svg]:size-3.5">
                <CheckIcon
                  aria-hidden="true"
                  className="text-(--s-foreground)"
                />
              </MenuItemIndicator>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
