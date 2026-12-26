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
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@skateshop/ui/components/select";
import { type FormEvent, useActionState, useEffect, useState } from "react";

import {
  getSlugError,
  type NewStoreErrors,
  parseNewStore,
} from "@/lib/new-store";
import { toSlug } from "@/lib/slug";

import { createStoreAction, type CreateStoreState } from "./actions";

interface Option {
  value: string;
  label: string;
}

interface CreateStoreFormProps {
  rootDomain: string;
  countries: (Option & { currency: string })[];
  languages: (Option & { nativeLabel: string })[];
  suggestedName: string;
}

const initialState: CreateStoreState = {};
const slugPlaceholder = "kickflip-supply";
const reservedSlugError = getSlugError("admin");

const fieldIds = {
  name: "store-name",
  slug: "store-slug",
  country: "store-country",
  locales: "store-locales",
  defaultLocale: "store-default-locale",
} satisfies Record<keyof NewStoreErrors, string>;

function describedBy(...ids: (string | false | undefined)[]) {
  return ids.filter(Boolean).join(" ") || undefined;
}

function focusFirstInvalid(errors: NewStoreErrors, firstLocaleId: string) {
  const invalid = (Object.keys(fieldIds) as (keyof NewStoreErrors)[]).find(
    (field) => errors[field],
  );
  if (!invalid) return;
  const id = invalid === "locales" ? firstLocaleId : fieldIds[invalid];
  document.getElementById(id)?.focus();
}

export function CreateStoreForm({
  rootDomain,
  countries,
  languages,
  suggestedName,
}: CreateStoreFormProps) {
  const [state, formAction, isPending] = useActionState(
    createStoreAction,
    initialState,
  );
  const [name, setName] = useState(suggestedName);
  const [slug, setSlug] = useState(() => toSlug(suggestedName));
  const [hasEditedSlug, setHasEditedSlug] = useState(false);
  const [isSlugTouched, setIsSlugTouched] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [submittedSlug, setSubmittedSlug] = useState("");
  const [chosenLocales, setChosenLocales] = useState(["en"]);
  const [defaultLocale, setDefaultLocale] = useState("en");
  const [country, setCountry] = useState<string | null>(null);

  const chosenLanguages = languages.filter((language) =>
    chosenLocales.includes(language.value),
  );
  const chosenCountry = countries.find((option) => option.value === country);
  const firstLocaleId = `store-locale-${languages[0]?.value}`;

  const values = new FormData();
  values.set("name", name);
  values.set("slug", slug);
  values.set("country", country ?? "");
  for (const locale of chosenLocales) values.append("locales", locale);
  values.set("defaultLocale", defaultLocale);
  const clientErrors = parseNewStore(values).errors ?? {};

  const trimmedSlug = slug.trim();
  const slugCheck = getSlugError(trimmedSlug);
  const slugError =
    (slug && (isSlugTouched || hasSubmitted || slugCheck === reservedSlugError)
      ? slugCheck
      : null) ??
    (hasSubmitted ? clientErrors.slug : undefined) ??
    (trimmedSlug === submittedSlug ? state.errors?.slug : undefined);
  const errors: NewStoreErrors = {
    ...state.errors,
    ...(hasSubmitted ? clientErrors : {}),
    slug: slugError ?? undefined,
  };

  useEffect(() => {
    if (state.errors) focusFirstInvalid(state.errors, firstLocaleId);
  }, [state, firstLocaleId]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (isPending) {
      event.preventDefault();
      return;
    }
    setHasSubmitted(true);
    setSubmittedSlug(trimmedSlug);
    if (Object.keys(clientErrors).length === 0) return;
    event.preventDefault();
    focusFirstInvalid(clientErrors, firstLocaleId);
  }

  function toggleLocale(locale: string, isChecked: boolean) {
    const next = isChecked
      ? [...chosenLocales, locale]
      : chosenLocales.filter((value) => value !== locale);
    setChosenLocales(next);
    if (!next.includes(defaultLocale) && next[0]) setDefaultLocale(next[0]);
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,32rem)_16rem] lg:gap-16">
      <form action={formAction} noValidate onSubmit={onSubmit}>
        <FieldGroup>
          <Field data-invalid={errors.name ? true : undefined}>
            <FieldLabel htmlFor="store-name">Store name</FieldLabel>
            <Input
              id="store-name"
              name="name"
              required
              maxLength={80}
              autoComplete="organization"
              placeholder="Kickflip Supply"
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
            <Input
              id="store-slug"
              name="slug"
              required
              minLength={3}
              maxLength={63}
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              dir="ltr"
              placeholder={slugPlaceholder}
              value={slug}
              className="font-mono"
              aria-invalid={errors.slug ? true : undefined}
              aria-describedby={describedBy(
                trimmedSlug && "store-slug-preview",
                "store-slug-description",
                errors.slug && "store-slug-error",
              )}
              onChange={(event) => {
                setHasEditedSlug(event.target.value !== "");
                setSlug(event.target.value.toLowerCase());
              }}
              onBlur={() => setIsSlugTouched(true)}
            />
            {trimmedSlug ? (
              <p
                id="store-slug-preview"
                dir="ltr"
                translate="no"
                className="font-mono text-xs leading-5 break-all text-muted-foreground"
              >
                <span className="sr-only">Store address: </span>
                <span className="text-foreground">{trimmedSlug}</span>.
                {rootDomain}
              </p>
            ) : null}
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
                <SelectGroup>
                  {countries.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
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

          {chosenLanguages.length > 1 ? (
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
                  <SelectGroup>
                    {chosenLanguages.map((language) => (
                      <SelectItem key={language.value} value={language.value}>
                        {language.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldDescription id="store-default-locale-description">
                Served at the store's address without a language in the path.
              </FieldDescription>
              <FieldError id="store-default-locale-error">
                {errors.defaultLocale}
              </FieldError>
            </Field>
          ) : (
            <input type="hidden" name="defaultLocale" value={defaultLocale} />
          )}

          {state.formError ? <FieldError>{state.formError}</FieldError> : null}

          <Field orientation="horizontal">
            <Button
              type="submit"
              aria-disabled={isPending || undefined}
              className="aria-disabled:opacity-60"
            >
              {isPending ? "Creating store…" : "Create store"}
            </Button>
          </Field>
        </FieldGroup>
      </form>

      <aside
        aria-label="New store summary"
        className="border-t border-border pt-6 lg:self-start lg:border-s lg:border-t-0 lg:ps-6 lg:pt-0"
      >
        <dl className="flex flex-col gap-5 text-[0.8125rem] leading-4.5">
          <div className="flex flex-col gap-1.5">
            <dt className="text-xs leading-4 text-muted-foreground">Address</dt>
            <dd
              dir="ltr"
              translate="no"
              className={
                trimmedSlug
                  ? "font-mono text-xs leading-4 break-all text-foreground"
                  : "text-muted-foreground"
              }
            >
              {trimmedSlug ? `${trimmedSlug}.${rootDomain}` : "Not chosen yet"}
            </dd>
          </div>
          <div className="flex flex-col gap-1.5">
            <dt className="text-xs leading-4 text-muted-foreground">
              Currency
            </dt>
            <dd
              className={
                chosenCountry
                  ? "font-medium text-foreground"
                  : "text-muted-foreground"
              }
            >
              {chosenCountry?.currency ?? "Set by the country"}
            </dd>
          </div>
          <div className="flex flex-col gap-1.5">
            <dt className="text-xs leading-4 text-muted-foreground">
              Languages
            </dt>
            <dd className="font-medium text-foreground">
              {chosenLanguages.length > 0
                ? chosenLanguages.map((language) => language.label).join(", ")
                : "None yet"}
            </dd>
          </div>
          <div className="flex flex-col gap-1.5">
            <dt className="text-xs leading-4 text-muted-foreground">
              After this
            </dt>
            <dd className="text-muted-foreground">
              Set up payments with Stripe, then add products.
            </dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}
