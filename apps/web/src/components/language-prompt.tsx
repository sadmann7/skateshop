"use client";

import { cn } from "@skateshop/ui/lib/utils";
import { LanguagesIcon, XIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useSyncExternalStore } from "react";

import {
  getPreferredLocale,
  hasChosenLanguage,
  rememberLanguageChoice,
  subscribeToLanguageChoice,
} from "@/lib/language-choice";
import { withSearch } from "@/lib/language-links";
import { getDirection, type Locale } from "@/lib/locales";

export interface LanguagePromptOption {
  locale: Locale;
  href: string;
  label: string;
  dismissLabel: string;
}

interface LanguagePromptProps {
  storeSlug: string;
  locale: Locale;
  options: LanguagePromptOption[];
  isUnderHeader?: boolean;
}

export function LanguagePrompt(props: LanguagePromptProps) {
  const { storeSlug, locale, options } = props;
  const target = useSyncExternalStore(
    subscribeToLanguageChoice,
    () =>
      hasChosenLanguage(storeSlug)
        ? null
        : getPreferredLocale(
            navigator.languages,
            options.map((option) => option.locale),
          ),
    () => null,
  );
  const option =
    target && target !== locale
      ? options.find((candidate) => candidate.locale === target)
      : undefined;
  if (!option) return null;

  return (
    <Suspense
      fallback={<LanguagePromptCard {...props} option={option} search="" />}
    >
      <LanguagePromptWithSearch {...props} option={option} />
    </Suspense>
  );
}

interface LanguagePromptCardProps extends LanguagePromptProps {
  option: LanguagePromptOption;
  search: string;
}

function LanguagePromptWithSearch(
  props: Omit<LanguagePromptCardProps, "search">,
) {
  const search = useSearchParams().toString();
  return <LanguagePromptCard {...props} search={search} />;
}

function LanguagePromptCard({
  storeSlug,
  option,
  search,
  isUnderHeader = false,
}: LanguagePromptCardProps) {
  return (
    <div
      data-language-prompt={isUnderHeader ? "header" : ""}
      lang={option.locale}
      dir={getDirection(option.locale)}
      className={cn(
        "s-ui fixed inset-x-0 bottom-4 z-30 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-1 rounded-(--s-radius-tile) bg-(--s-background) py-1 ps-3.5 pe-1 text-(--s-foreground) shadow-(--s-menu-shadow)",
        isUnderHeader &&
          "max-lg:sticky max-lg:top-17 max-lg:bottom-auto max-lg:mt-3 max-lg:-mb-13 md:max-lg:top-19",
      )}
    >
      <LanguagesIcon
        aria-hidden="true"
        strokeWidth={1.5}
        className="size-4 shrink-0 text-(--s-soft)"
      />
      <a
        href={withSearch(option.href, search)}
        hrefLang={option.locale}
        onClick={() => rememberLanguageChoice(storeSlug)}
        className="min-w-0 truncate rounded-(--s-radius-badge) px-1.5 py-1.5 text-sm/5 font-medium underline underline-offset-4 transition-colors hover:text-(--s-body) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
      >
        {option.label}
      </a>
      <button
        type="button"
        aria-label={option.dismissLabel}
        onClick={() => rememberLanguageChoice(storeSlug)}
        className="flex size-8 shrink-0 items-center justify-center rounded-(--s-radius-button) text-(--s-soft) transition-colors hover:bg-(--s-tile) hover:text-(--s-foreground) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
      >
        <XIcon aria-hidden="true" strokeWidth={1.5} className="size-4" />
      </button>
    </div>
  );
}
