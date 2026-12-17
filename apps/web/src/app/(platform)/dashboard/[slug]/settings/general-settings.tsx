"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@skateshop/ui/components/select";
import { Switch } from "@skateshop/ui/components/switch";
import { Textarea } from "@skateshop/ui/components/textarea";
import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";
import { useState } from "react";

import { useSettingsSection } from "./settings-save-form";

interface Option {
  value: string;
  label: string;
}

interface LanguageOption extends Option {
  nativeLabel: string;
}

interface MissingTranslationSummary {
  locale: string;
  count: number;
  firstProductId: string;
  firstProductName: string;
}

interface GeneralSettingsProps {
  storeSlug: string;
  canManageDomain: boolean;
  storeUrl: string;
  storeHost: string;
  countryLabel: string;
  isCountryLocked: boolean;
  countries: Option[];
  languages: LanguageOption[];
  missingTranslations: MissingTranslationSummary[];
  initialValues: {
    name: string;
    description: string;
    country: string;
    locales: string[];
    defaultLocale: string;
  };
}

function describedBy(...ids: (string | false | undefined)[]) {
  return ids.filter(Boolean).join(" ") || undefined;
}

function sameLocales(left: string[], right: string[]) {
  if (left.length !== right.length) return false;
  const sortedLeft = [...left].sort();
  const sortedRight = [...right].sort();
  return sortedLeft.every((value, index) => value === sortedRight[index]);
}

export function GeneralSettings({
  storeSlug,
  canManageDomain,
  storeUrl,
  storeHost,
  countryLabel,
  isCountryLocked,
  countries,
  languages,
  missingTranslations,
  initialValues,
}: GeneralSettingsProps) {
  const [name, setName] = useState(initialValues.name);
  const [description, setDescription] = useState(initialValues.description);
  const [country, setCountry] = useState(initialValues.country);
  const [chosenLocales, setChosenLocales] = useState(initialValues.locales);
  const [defaultLocale, setDefaultLocale] = useState(
    initialValues.defaultLocale,
  );

  const isDirty =
    name.trim() !== initialValues.name.trim() ||
    description.trim() !== initialValues.description.trim() ||
    (!isCountryLocked && country !== initialValues.country) ||
    defaultLocale !== initialValues.defaultLocale ||
    !sameLocales(chosenLocales, initialValues.locales);
  const { state } = useSettingsSection("General", isDirty);
  const errors = state.errors ?? {};
  const hasLanguagesError = Boolean(errors.locales || errors.defaultLocale);
  const firstLanguageSwitchId = `settings-locale-${languages[0]?.value}`;

  const missingForEnabled = missingTranslations.filter((entry) =>
    chosenLocales.includes(entry.locale),
  );
  const isDefaultMissing = missingForEnabled.some(
    (entry) => entry.locale === defaultLocale,
  );
  const primaryMissing =
    missingForEnabled.find((entry) => entry.locale === defaultLocale) ??
    missingForEnabled[0];
  const languageLabelByCode = new Map(
    languages.map((language) => [language.value, language.label]),
  );
  const missingLanguageLabel = primaryMissing
    ? (languageLabelByCode.get(primaryMissing.locale) ?? primaryMissing.locale)
    : "";
  const defaultLanguageLabel =
    languageLabelByCode.get(defaultLocale) ?? defaultLocale;
  const missingFallbackClause = isDefaultMissing
    ? "so shoppers see another saved language."
    : `so ${missingLanguageLabel} shoppers see the ${defaultLanguageLabel} one.`;

  function toggleLocale(locale: string) {
    if (locale === defaultLocale) return;
    setChosenLocales(
      chosenLocales.includes(locale)
        ? chosenLocales.filter((value) => value !== locale)
        : [...chosenLocales, locale],
    );
  }

  return (
    <>
      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-sm leading-4.5 font-medium text-foreground">
            General
          </h2>
          <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
            Shown in the store's header, its tab title and Stripe Checkout.
          </p>
        </div>

        <div className="flex flex-col gap-4.5 p-5">
          <Field data-invalid={errors.name ? true : undefined}>
            <FieldLabel htmlFor="settings-name">Store name</FieldLabel>
            <Input
              id="settings-name"
              name="name"
              required
              maxLength={80}
              autoComplete="organization"
              placeholder="Kickflip Supply"
              dir="auto"
              value={name}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={describedBy(
                errors.name && "settings-name-error",
              )}
              onChange={(event) => setName(event.target.value)}
            />
            <FieldError id="settings-name-error">{errors.name}</FieldError>
          </Field>

          <Field data-invalid={errors.description ? true : undefined}>
            <FieldLabel htmlFor="settings-description">Description</FieldLabel>
            <Textarea
              id="settings-description"
              name="description"
              maxLength={300}
              dir="auto"
              placeholder="Decks, wheels and hardware for street skating."
              value={description}
              aria-invalid={errors.description ? true : undefined}
              aria-describedby={describedBy(
                "settings-description-help",
                errors.description && "settings-description-error",
              )}
              onChange={(event) => setDescription(event.target.value)}
            />
            <FieldDescription id="settings-description-help">
              Shown under the store name on the storefront and in search
              results.
            </FieldDescription>
            <FieldError id="settings-description-error">
              {errors.description}
            </FieldError>
          </Field>
        </div>

        <div className="divide-y divide-border border-t border-border">
          <div className="flex flex-col items-start gap-1 px-5 py-4">
            <p className="text-sm leading-4.5 font-medium text-foreground">
              Address
            </p>
            <a
              href={storeUrl}
              target="_blank"
              rel="noreferrer"
              dir="ltr"
              className="rounded-sm font-mono text-xs leading-4.5 break-all text-foreground underline-offset-2 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              {storeHost}
            </a>
            <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
              Links and search results point here, so it stays fixed.
              {canManageDomain ? (
                <>
                  {" "}
                  Serve the store from your own domain in{" "}
                  <Link
                    href={`/dashboard/${storeSlug}/settings/domain`}
                    className="text-foreground underline underline-offset-2 transition-colors hover:text-foreground/80"
                  >
                    Domain
                  </Link>
                  .
                </>
              ) : null}
            </p>
          </div>
          {isCountryLocked ? (
            <div className="flex flex-col items-start gap-1 px-5 py-4">
              <p className="text-sm leading-4.5 font-medium text-foreground">
                Country and currency
              </p>
              <p className="text-sm leading-4.5 text-foreground">
                {countryLabel}
              </p>
              <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
                Set by the Stripe account, which can't move countries.
              </p>
              <FieldError id="settings-country-error">
                {errors.country}
              </FieldError>
            </div>
          ) : (
            <div className="px-5 py-4">
              <Field data-invalid={errors.country ? true : undefined}>
                <FieldLabel htmlFor="settings-country">
                  Country and currency
                </FieldLabel>
                <Select
                  name="country"
                  required
                  items={countries}
                  value={country}
                  onValueChange={(value) => {
                    if (typeof value === "string") setCountry(value);
                  }}
                >
                  <SelectTrigger
                    id="settings-country"
                    className="w-full sm:max-w-xs"
                    aria-invalid={errors.country ? true : undefined}
                    aria-describedby={describedBy(
                      "settings-country-description",
                      errors.country && "settings-country-error",
                    )}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {countries.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <FieldDescription id="settings-country-description">
                  Sets the store's currency. Locked once you connect a Stripe
                  account.
                </FieldDescription>
                <FieldError id="settings-country-error">
                  {errors.country}
                </FieldError>
              </Field>
            </div>
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2
            id="settings-languages-heading"
            className="text-sm leading-4.5 font-medium text-foreground"
          >
            Languages
          </h2>
          <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
            Shoppers switch between these from the store's menu. The default
            lives at the root, the others under their own path.
          </p>
        </div>

        {chosenLocales.map((locale) => (
          <input key={locale} type="hidden" name="locales" value={locale} />
        ))}
        <input type="hidden" name="defaultLocale" value={defaultLocale} />

        <ul
          aria-labelledby="settings-languages-heading"
          className="divide-y divide-border"
        >
          {languages.map((language) => {
            const isEnabled = chosenLocales.includes(language.value);
            const isDefault = defaultLocale === language.value;
            const switchId = `settings-locale-${language.value}`;
            const hasEnglishName = language.label !== language.nativeLabel;

            return (
              <li
                key={language.value}
                className="flex items-center gap-3 px-5 py-3"
              >
                <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
                  <label
                    htmlFor={switchId}
                    lang={language.value}
                    dir="auto"
                    className={cn(
                      "max-w-full truncate text-sm leading-4.5 font-medium",
                      isEnabled ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {language.nativeLabel}
                  </label>
                  <span className="flex min-h-4.5 min-w-0 items-center gap-1.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
                    {hasEnglishName ? (
                      <span className="truncate">{language.label}</span>
                    ) : null}
                    {hasEnglishName && isEnabled ? (
                      <span aria-hidden="true">·</span>
                    ) : null}
                    {isEnabled ? (
                      <span
                        dir="ltr"
                        className="font-mono text-xs text-foreground/80"
                      >
                        {isDefault ? "/" : `/${language.value}`}
                      </span>
                    ) : null}
                  </span>
                </div>
                {isDefault ? (
                  <span className="inline-flex h-6 shrink-0 items-center rounded-md bg-muted px-2 text-xs leading-4 font-medium text-foreground">
                    Default
                  </span>
                ) : isEnabled ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="shrink-0 text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      setDefaultLocale(language.value);
                      document.getElementById(switchId)?.focus();
                    }}
                  >
                    Make default
                    <span className="sr-only">
                      :{" "}
                      <span lang={language.value}>{language.nativeLabel}</span>
                    </span>
                  </Button>
                ) : null}
                <Switch
                  id={switchId}
                  aria-invalid={
                    (hasLanguagesError && switchId === firstLanguageSwitchId) ||
                    undefined
                  }
                  aria-describedby={describedBy(
                    isDefault && "settings-languages-default-hint",
                    errors.locales && "settings-locales-error",
                    errors.defaultLocale && "settings-default-locale-error",
                  )}
                  checked={isEnabled}
                  readOnly={isDefault}
                  className="data-readonly:cursor-not-allowed"
                  onCheckedChange={() => toggleLocale(language.value)}
                />
              </li>
            );
          })}
        </ul>

        {hasLanguagesError ? (
          <div className="flex flex-col gap-1 border-t border-border px-5 py-3">
            <FieldError id="settings-locales-error">
              {errors.locales}
            </FieldError>
            <FieldError id="settings-default-locale-error">
              {errors.defaultLocale}
            </FieldError>
          </div>
        ) : null}

        {primaryMissing ? (
          <div className="border-t border-border px-5 py-4">
            <div className="flex items-start gap-2.5 rounded-[10px] bg-warning/14 px-3 py-2.5 text-[0.8125rem] leading-4.5 text-foreground">
              <span
                aria-hidden="true"
                className="mt-1.5 size-1.5 shrink-0 rounded-full bg-warning"
              />
              <p>
                {primaryMissing.count === 1
                  ? `${primaryMissing.firstProductName} has no ${missingLanguageLabel} copy, ${missingFallbackClause}`
                  : `${primaryMissing.firstProductName} and ${primaryMissing.count - 1} other ${primaryMissing.count - 1 === 1 ? "product have" : "products have"} no ${missingLanguageLabel} copy, ${missingFallbackClause}`}{" "}
                <Link
                  href={`/dashboard/${storeSlug}/products/${primaryMissing.firstProductId}?language=${primaryMissing.locale}`}
                  className="underline underline-offset-2 transition-colors hover:text-foreground/80"
                >
                  Add it
                </Link>
              </p>
            </div>
          </div>
        ) : null}

        <p
          id="settings-languages-default-hint"
          className="border-t border-border px-5 py-3 text-xs leading-4 text-muted-foreground"
        >
          The default can't be turned off. Make another language the default
          first.
        </p>
      </section>
    </>
  );
}
