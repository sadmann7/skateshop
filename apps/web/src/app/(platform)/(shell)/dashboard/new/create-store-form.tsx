"use client";

import { Button } from "@skateshop/ui/components/button";
import { Checkbox } from "@skateshop/ui/components/checkbox";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@skateshop/ui/components/select";
import { useActionState, useEffect, useState } from "react";

import { toSlug } from "@/lib/slug";

import { createStoreAction, type CreateStoreState } from "./actions";

interface Option {
  value: string;
  label: string;
}

interface CreateStoreFormProps {
  rootDomain: string;
  countries: Option[];
  languages: (Option & { nativeLabel: string })[];
}

const initialState: CreateStoreState = {};

function describedBy(...ids: (string | false | undefined)[]) {
  return ids.filter(Boolean).join(" ") || undefined;
}

export function CreateStoreForm({
  rootDomain,
  countries,
  languages,
}: CreateStoreFormProps) {
  const [state, formAction, isPending] = useActionState(
    createStoreAction,
    initialState,
  );
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [hasEditedSlug, setHasEditedSlug] = useState(false);
  const [chosenLocales, setChosenLocales] = useState(["en"]);
  const [defaultLocale, setDefaultLocale] = useState("en");
  const [country, setCountry] = useState<string | null>(null);

  const errors = state.errors ?? {};
  const chosenLanguages = languages.filter((language) =>
    chosenLocales.includes(language.value),
  );

  useEffect(() => {
    const fieldIds = {
      name: "store-name",
      slug: "store-slug",
      country: "store-country",
      locales: `store-locale-${languages[0]?.value}`,
      defaultLocale: "store-default-locale",
    };
    const invalid = (Object.keys(fieldIds) as (keyof typeof fieldIds)[]).find(
      (field) => state.errors?.[field],
    );
    if (invalid) document.getElementById(fieldIds[invalid])?.focus();
  }, [state, languages]);

  function toggleLocale(locale: string, isChecked: boolean) {
    const next = isChecked
      ? [...chosenLocales, locale]
      : chosenLocales.filter((value) => value !== locale);
    setChosenLocales(next);
    if (!next.includes(defaultLocale) && next[0]) setDefaultLocale(next[0]);
  }

  return (
    <form action={formAction} className="max-w-lg">
      <FieldGroup>
        <Field data-invalid={errors.name ? true : undefined}>
          <FieldLabel htmlFor="store-name">Store name</FieldLabel>
          <Input
            id="store-name"
            name="name"
            required
            maxLength={80}
            autoComplete="organization"
            value={name}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={describedBy(errors.name && "store-name-error")}
            onChange={(event) => {
              setName(event.target.value);
              if (!hasEditedSlug) setSlug(toSlug(event.target.value));
            }}
          />
          <FieldError id="store-name-error">{errors.name}</FieldError>
        </Field>

        <Field data-invalid={errors.slug ? true : undefined}>
          <FieldLabel htmlFor="store-slug">Subdomain</FieldLabel>
          <div className="flex items-center gap-2">
            <Input
              id="store-slug"
              name="slug"
              required
              minLength={3}
              maxLength={63}
              autoCapitalize="none"
              spellCheck={false}
              dir="ltr"
              value={slug}
              aria-invalid={errors.slug ? true : undefined}
              aria-describedby={describedBy(
                "store-slug-host",
                "store-slug-description",
                errors.slug && "store-slug-error",
              )}
              onChange={(event) => {
                setHasEditedSlug(true);
                setSlug(event.target.value.toLowerCase());
              }}
            />
            <span
              id="store-slug-host"
              dir="ltr"
              className="shrink-0 text-sm text-muted-foreground"
            >
              .{rootDomain}
            </span>
          </div>
          <FieldDescription id="store-slug-description">
            Lowercase letters, numbers and hyphens. It can't be changed later.
          </FieldDescription>
          <FieldError id="store-slug-error">{errors.slug}</FieldError>
        </Field>

        <Field data-invalid={errors.country ? true : undefined}>
          <FieldLabel htmlFor="store-country">Country</FieldLabel>
          <Select
            name="country"
            required
            placeholder="Choose a country"
            items={countries}
            value={country}
            onValueChange={(value) => {
              if (typeof value === "string") setCountry(value);
            }}
          >
            <SelectTrigger
              id="store-country"
              className="w-full"
              aria-invalid={errors.country ? true : undefined}
              aria-describedby={describedBy(
                "store-country-description",
                errors.country && "store-country-error",
              )}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {countries.map((country) => (
                <SelectItem key={country.value} value={country.value}>
                  {country.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription id="store-country-description">
            Where the store sells from. It sets the currency and where orders
            ship.
          </FieldDescription>
          <FieldError id="store-country-error">{errors.country}</FieldError>
        </Field>

        <FieldSet data-invalid={errors.locales ? true : undefined}>
          <FieldLegend variant="label">Languages</FieldLegend>
          <FieldGroup className="gap-3">
            {languages.map((language) => (
              <Field key={language.value} orientation="horizontal">
                <Checkbox
                  id={`store-locale-${language.value}`}
                  name="locales"
                  value={language.value}
                  checked={chosenLocales.includes(language.value)}
                  aria-invalid={errors.locales ? true : undefined}
                  aria-describedby={describedBy(
                    errors.locales && "store-locales-error",
                  )}
                  onCheckedChange={(checked) =>
                    toggleLocale(language.value, checked === true)
                  }
                />
                <FieldLabel
                  htmlFor={`store-locale-${language.value}`}
                  className="font-normal"
                >
                  {language.label}
                  {language.nativeLabel !== language.label && (
                    <span
                      lang={language.value}
                      className="text-muted-foreground"
                    >
                      {language.nativeLabel}
                    </span>
                  )}
                </FieldLabel>
              </Field>
            ))}
          </FieldGroup>
          <FieldError id="store-locales-error">{errors.locales}</FieldError>
        </FieldSet>

        <Field data-invalid={errors.defaultLocale ? true : undefined}>
          <FieldLabel htmlFor="store-default-locale">
            Default language
          </FieldLabel>
          <Select
            name="defaultLocale"
            required
            value={defaultLocale}
            items={chosenLanguages}
            onValueChange={(value) => {
              if (typeof value === "string") setDefaultLocale(value);
            }}
          >
            <SelectTrigger
              id="store-default-locale"
              className="w-full"
              aria-invalid={errors.defaultLocale ? true : undefined}
              aria-describedby={describedBy(
                "store-default-locale-description",
                errors.defaultLocale && "store-default-locale-error",
              )}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {chosenLanguages.map((language) => (
                <SelectItem key={language.value} value={language.value}>
                  {language.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription id="store-default-locale-description">
            Served at the store's address without a language in the path.
          </FieldDescription>
          <FieldError id="store-default-locale-error">
            {errors.defaultLocale}
          </FieldError>
        </Field>

        <Field orientation="horizontal">
          <Button type="submit" disabled={isPending}>
            {isPending ? "Creating store…" : "Create store"}
          </Button>
        </Field>
      </FieldGroup>
    </form>
  );
}
