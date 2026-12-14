import { Field, FieldError, FieldLabel } from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";
import {
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@skateshop/ui/components/tabs";
import { cn } from "@skateshop/ui/lib/utils";
import { type ReactNode, useState } from "react";

import type { StoreLanguage } from "@/lib/locales";

import { getPageSlugError, maxPageTitle } from "@/lib/page-form";
import { getPostSlugError } from "@/lib/post-form";
import {
  editProductHandle,
  type ProductHandle,
  renameProductHandle,
} from "@/lib/product-handle";

interface TranslationTabsProps {
  label: string;
  languages: StoreLanguage[];
  language: string;
  onLanguageChange: (value: string) => void;
  translations: Partial<Record<string, { title: string }>>;
  children: ReactNode;
  renderTranslation: (item: StoreLanguage) => ReactNode;
}

export function TranslationTabs({
  label,
  languages,
  language,
  onLanguageChange,
  translations,
  children,
  renderTranslation,
}: TranslationTabsProps) {
  const defaultLocale = languages[0]?.locale;
  if (!defaultLocale || languages.length < 2) return children;
  return (
    <Tabs
      value={language}
      onValueChange={(value) => {
        if (value) onLanguageChange(value);
      }}
      className="flex flex-col gap-4.5"
    >
      <TabsList variant="line" aria-label={label}>
        {languages.map((item) => {
          const isMissing =
            item.locale !== defaultLocale && !translations[item.locale]?.title;
          return (
            <TabsTab
              key={item.locale}
              variant="line"
              value={item.locale}
              aria-label={
                isMissing ? `${item.label}, not translated` : undefined
              }
            >
              {item.label}
              {isMissing ? (
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-warning"
                />
              ) : null}
            </TabsTab>
          );
        })}
      </TabsList>
      <TabsPanel value={defaultLocale} keepMounted>
        {children}
      </TabsPanel>
      {languages.slice(1).map((item) => (
        <TabsPanel key={item.locale} value={item.locale} keepMounted>
          {renderTranslation(item)}
        </TabsPanel>
      ))}
    </Tabs>
  );
}

interface TranslatedTitle {
  title: string;
  handle: ProductHandle;
}

interface TranslatedTitleFieldsProps {
  kind: "page" | "post";
  item: StoreLanguage;
  defaultLanguage: StoreLanguage | undefined;
  defaultTitle: string;
  defaultSlug: string;
  savedTitle: string | undefined;
  translation: TranslatedTitle | undefined;
  storeUrlPreview: string;
  field: (part: "title" | "slug") => string;
  fieldId: (field: string) => string;
  errors: Partial<Record<string, string>>;
  onChange: (
    changes: (current: TranslatedTitle) => Partial<TranslatedTitle>,
  ) => void;
}

export function TranslatedTitleFields({
  kind,
  item,
  defaultLanguage,
  defaultTitle,
  defaultSlug,
  savedTitle,
  translation,
  storeUrlPreview,
  field,
  fieldId,
  errors,
  onChange,
}: TranslatedTitleFieldsProps) {
  const [touched, setTouched] = useState(false);
  const path = kind === "page" ? "pages" : "blog";
  const titleError = errors[field("title")];
  const slug = translation?.handle.value ?? "";
  const getSlugError = kind === "page" ? getPageSlugError : getPostSlugError;
  const slugError =
    (touched && translation?.title && slug ? getSlugError(slug) : null) ??
    errors[field("slug")];
  return (
    <>
      {!savedTitle && !translation?.title ? (
        <div className="flex items-start gap-2.5 rounded-lg bg-warning/14 px-3 py-2.5 text-[13px]/4.5 text-foreground">
          <span
            aria-hidden="true"
            className="mt-1.5 size-1.5 shrink-0 rounded-full bg-warning"
          />
          <p>
            Not translated yet, so {item.label} shoppers see the{" "}
            {defaultLanguage?.label} {kind}. Add a title to start.
          </p>
        </div>
      ) : null}
      <Field data-invalid={titleError ? true : undefined}>
        <FieldLabel
          htmlFor={fieldId(field("title"))}
          className="text-[13px]/5 font-medium"
        >
          Title in {item.label}
        </FieldLabel>
        <Input
          id={fieldId(field("title"))}
          name={field("title")}
          maxLength={maxPageTitle}
          autoComplete="off"
          lang={item.locale}
          dir={item.direction}
          placeholder={
            item.direction === defaultLanguage?.direction
              ? defaultTitle
              : undefined
          }
          value={translation?.title ?? ""}
          aria-invalid={titleError ? true : undefined}
          onChange={(event) => {
            const value = event.target.value;
            onChange((current) => ({
              title: value,
              handle: renameProductHandle(current.handle, value, item.locale),
            }));
          }}
          className="h-8 rounded-md px-2.5 text-[13px]"
        />
        <FieldError>{titleError}</FieldError>
      </Field>
      <Field data-invalid={slugError ? true : undefined}>
        <FieldLabel
          htmlFor={fieldId(field("slug"))}
          className="text-[13px]/5 font-medium"
        >
          URL in {item.label}
        </FieldLabel>
        <div
          dir="ltr"
          className={cn(
            "flex h-8 items-center rounded-md bg-card px-2.5 shadow-[inset_0_0_0_1px_var(--input)] focus-within:ring-3 focus-within:ring-ring/50",
            slugError && "shadow-[inset_0_0_0_1px_var(--destructive)]",
          )}
        >
          <span className="hidden shrink-0 font-mono text-[13px] text-muted-foreground sm:inline">
            {storeUrlPreview}/{item.locale}/{path}/
          </span>
          <span className="shrink-0 font-mono text-[13px] text-muted-foreground sm:hidden">
            /{item.locale}/{path}/
          </span>
          <input
            id={fieldId(field("slug"))}
            name={field("slug")}
            maxLength={100}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            placeholder={
              defaultSlug || (kind === "page" ? "shipping" : "summer-hours")
            }
            value={slug}
            aria-invalid={slugError ? true : undefined}
            onChange={(event) => {
              const handle = editProductHandle(event.target.value, item.locale);
              onChange(() => ({ handle }));
            }}
            onBlur={() => setTouched(true)}
            className="h-full min-w-0 flex-1 bg-transparent font-mono text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>
        <FieldError>{slugError}</FieldError>
      </Field>
    </>
  );
}
