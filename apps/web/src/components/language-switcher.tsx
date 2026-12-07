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
      <MenuTrigger className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none data-open:bg-muted">
        <GlobeIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
        <span className="sr-only">{label}: </span>
        <span lang={locale}>{getLanguageName(locale)}</span>
        <ChevronDownIcon
          aria-hidden="true"
          className="size-3.5 shrink-0 text-muted-foreground"
        />
      </MenuTrigger>
      <MenuContent keepMounted align="end" className="min-w-44">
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
            >
              <span lang={link.locale}>{getLanguageName(link.locale)}</span>
              {link.locale === locale ? (
                <CheckIcon aria-hidden="true" className="ms-auto size-4" />
              ) : null}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
