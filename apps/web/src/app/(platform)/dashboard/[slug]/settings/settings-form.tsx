"use client";

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@skateshop/ui/components/alert-dialog";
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
import { useShortcut, useShortcutHint } from "@skateshop/ui/hooks/use-shortcut";
import { cn } from "@skateshop/ui/lib/utils";
import { ArrowUpRightIcon } from "lucide-react";
import Link from "next/link";
import {
  createContext,
  type ReactNode,
  use,
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { useLeaveGuard } from "@/hooks/use-leave-guard";

import {
  archiveStoreAction,
  type ArchiveStoreState,
  type StoreSettingsState,
  updateStoreSettingsAction,
} from "./actions";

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

interface SettingsFormProps {
  storeSlug: string;
  storeUrl: string;
  storeHost: string;
  countryLabel: string;
  isCountryLocked: boolean;
  maxStores: number;
  countries: Option[];
  languages: LanguageOption[];
  missingTranslations: MissingTranslationSummary[];
  appearance?: ReactNode;
  receipts?: ReactNode;
  policies?: ReactNode;
  domains?: ReactNode;
  developers?: ReactNode;
  tax?: ReactNode;
  emails?: ReactNode;
  checkout?: ReactNode;
  initialValues: {
    name: string;
    description: string;
    country: string;
    locales: string[];
    defaultLocale: string;
  };
}

type SettingsSection = "General" | "Languages" | "Checkout" | "Tax" | "Emails";

const sectionOrder: SettingsSection[] = [
  "General",
  "Languages",
  "Checkout",
  "Tax",
  "Emails",
];

interface SettingsSaveContextValue {
  state: StoreSettingsState;
  isPending: boolean;
  setSectionDirty: (section: SettingsSection, isDirty: boolean) => void;
}

const SettingsSaveContext = createContext<SettingsSaveContextValue | null>(
  null,
);

export function useSettingsSection(section: SettingsSection, isDirty: boolean) {
  const context = use(SettingsSaveContext);
  if (!context) {
    throw new Error("useSettingsSection must be used inside SettingsForm.");
  }
  const { setSectionDirty } = context;
  useEffect(() => {
    setSectionDirty(section, isDirty);
    return () => setSectionDirty(section, false);
  }, [section, isDirty, setSectionDirty]);
  return context;
}

function formatList(items: string[]) {
  return new Intl.ListFormat("en", { type: "conjunction" }).format(items);
}

const initialSettingsState: StoreSettingsState = {};
const initialArchiveState: ArchiveStoreState = {};

function describedBy(...ids: (string | false | undefined)[]) {
  return ids.filter(Boolean).join(" ") || undefined;
}

function sameLocales(left: string[], right: string[]) {
  if (left.length !== right.length) return false;
  const sortedLeft = [...left].sort();
  const sortedRight = [...right].sort();
  return sortedLeft.every((value, index) => value === sortedRight[index]);
}

export function SettingsForm({
  storeSlug,
  storeUrl,
  storeHost,
  countryLabel,
  isCountryLocked,
  maxStores,
  countries,
  languages,
  missingTranslations,
  appearance,
  receipts,
  policies,
  domains,
  developers,
  tax,
  emails,
  checkout,
  initialValues,
}: SettingsFormProps) {
  const [state, formAction, isPending] = useActionState(
    updateStoreSettingsAction.bind(null, storeSlug),
    initialSettingsState,
  );
  const [archiveState, archiveAction, isArchiving] = useActionState(
    archiveStoreAction.bind(null, storeSlug),
    initialArchiveState,
  );

  const formRef = useRef<HTMLFormElement>(null);
  const saveHint = useShortcutHint("mod+s");
  const [dirtySections, setDirtySections] = useState<
    Partial<Record<SettingsSection, boolean>>
  >({});
  const setSectionDirty = useCallback(
    (section: SettingsSection, isDirty: boolean) => {
      setDirtySections((current) =>
        Boolean(current[section]) === isDirty
          ? current
          : { ...current, [section]: isDirty },
      );
    },
    [],
  );

  const [name, setName] = useState(initialValues.name);
  const [description, setDescription] = useState(initialValues.description);
  const [country, setCountry] = useState(initialValues.country);
  const [chosenLocales, setChosenLocales] = useState(initialValues.locales);
  const [defaultLocale, setDefaultLocale] = useState(
    initialValues.defaultLocale,
  );

  const errors = state.errors ?? {};
  const hasLanguagesError = Boolean(errors.locales || errors.defaultLocale);
  const firstLanguageSwitchId = `settings-locale-${languages[0]?.value}`;

  const isGeneralDirty =
    name.trim() !== initialValues.name.trim() ||
    description.trim() !== initialValues.description.trim() ||
    (!isCountryLocked && country !== initialValues.country);
  const isLanguagesDirty =
    defaultLocale !== initialValues.defaultLocale ||
    !sameLocales(chosenLocales, initialValues.locales);
  const unsavedSections = sectionOrder.filter((section) =>
    section === "General"
      ? isGeneralDirty
      : section === "Languages"
        ? isLanguagesDirty
        : dirtySections[section],
  );
  const isDirty = unsavedSections.length > 0;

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

  useEffect(() => {
    const fieldIds = {
      name: "settings-name",
      description: "settings-description",
      country: "settings-country",
      locales: firstLanguageSwitchId,
      defaultLocale: firstLanguageSwitchId,
      tax: "settings-tax-enabled",
      emails: "settings-low-stock-threshold",
      checkout: "settings-line-quantity-limit",
    };
    const invalid = (Object.keys(fieldIds) as (keyof typeof fieldIds)[]).find(
      (field) => state.errors?.[field],
    );
    if (invalid) document.getElementById(fieldIds[invalid])?.focus();
  }, [state, firstLanguageSwitchId]);

  useShortcut("mod+s", () => formRef.current?.requestSubmit(), {
    when: () => {
      const focused = document.activeElement;
      const focusedForm = focused?.closest("form");
      return (
        !isPending &&
        !isArchiving &&
        !focused?.closest('[role="dialog"], [role="alertdialog"]') &&
        (!focusedForm || focusedForm === formRef.current)
      );
    },
    description: "Save settings",
  });

  useLeaveGuard(isDirty);

  function toggleLocale(locale: string) {
    if (locale === defaultLocale) return;
    setChosenLocales(
      chosenLocales.includes(locale)
        ? chosenLocales.filter((value) => value !== locale)
        : [...chosenLocales, locale],
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-0">
      <div className="flex min-w-0 flex-col gap-5 lg:pe-10">
        <form
          ref={formRef}
          action={formAction}
          noValidate
          className="flex flex-col gap-5"
        >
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
                <FieldLabel htmlFor="settings-description">
                  Description
                </FieldLabel>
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

            <div className="divide-y divide-border border-t border-border empty:hidden">
              {isCountryLocked ? (
                errors.country ? (
                  <div className="px-5 py-3.5">
                    <FieldError id="settings-country-error">
                      {errors.country}
                    </FieldError>
                  </div>
                ) : null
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
                      Sets the store's currency. Locked once you connect a
                      Stripe account.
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
                          isEnabled
                            ? "text-foreground"
                            : "text-muted-foreground",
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
                          <span lang={language.value}>
                            {language.nativeLabel}
                          </span>
                        </span>
                      </Button>
                    ) : null}
                    <Switch
                      id={switchId}
                      aria-invalid={
                        (hasLanguagesError &&
                          switchId === firstLanguageSwitchId) ||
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

          <SettingsSaveContext value={{ state, isPending, setSectionDirty }}>
            {checkout}
            {tax}
            {emails}
          </SettingsSaveContext>

          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-5 py-3",
              isDirty && "sticky bottom-3 z-10 shadow-edge-popover",
            )}
          >
            <p
              role="status"
              aria-live="polite"
              className={cn(
                "text-[0.8125rem] leading-4.5",
                errors.form ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {errors.form
                ? errors.form
                : isDirty
                  ? `Unsaved changes in ${formatList(unsavedSections)}.`
                  : state.savedAt
                    ? "Settings saved."
                    : "All changes saved."}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                render={<a href={storeUrl} target="_blank" rel="noreferrer" />}
              >
                View store
                <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isPending}
                aria-keyshortcuts={saveHint.ariaKeyshortcuts}
              >
                {isPending ? "Saving…" : "Save"}
                <kbd
                  aria-hidden="true"
                  className="hidden font-sans text-xs text-primary-foreground/60 md:inline"
                >
                  {saveHint.text}
                </kbd>
              </Button>
            </div>
          </div>
        </form>

        {appearance}

        {receipts}

        {policies}

        {domains}

        {developers}

        <section className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="border-b border-border px-5 py-4">
            <h2 className="text-sm leading-4.5 font-medium text-foreground">
              Archive
            </h2>
            <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
              Close this store and free one of your store slots.
            </p>
          </div>

          <div className="flex flex-col items-start gap-3 p-5">
            <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
              Archiving takes{" "}
              <span dir="ltr" className="font-mono text-xs text-foreground">
                {storeHost}
              </span>{" "}
              offline and removes it from your dashboard. Past orders and
              products stay intact.
            </p>
            <AlertDialog dismissible={!isArchiving}>
              <AlertDialogTrigger
                render={
                  <Button type="button" variant="destructive" size="sm" />
                }
              >
                Archive store
              </AlertDialogTrigger>
              <AlertDialogBackdrop />
              <AlertDialogContent>
                <div className="flex flex-col gap-1.5">
                  <AlertDialogTitle>
                    Archive {initialValues.name}?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    {storeHost} will go offline immediately and leave your
                    dashboard. Past orders and products stay intact, and you'll
                    free one of your {maxStores} store slots.
                  </AlertDialogDescription>
                </div>
                {archiveState.error ? (
                  <p role="alert" className="text-sm text-destructive">
                    {archiveState.error}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <AlertDialogClose
                    render={
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isArchiving}
                      />
                    }
                  >
                    Cancel
                  </AlertDialogClose>
                  <form action={archiveAction}>
                    <Button
                      type="submit"
                      variant="destructive"
                      size="sm"
                      disabled={isArchiving}
                    >
                      {isArchiving ? "Archiving…" : "Archive store"}
                    </Button>
                  </form>
                </div>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </section>
      </div>

      <aside
        aria-label="Store"
        className="border-t border-border pt-6 lg:sticky lg:top-7 lg:self-start lg:border-s lg:border-t-0 lg:ps-6 lg:pt-0"
      >
        <dl className="flex flex-col gap-5 text-[0.8125rem] leading-4.5">
          <div className="flex flex-col gap-1.5">
            <dt className="text-xs leading-4 text-muted-foreground">Address</dt>
            <dd className="flex flex-col gap-1">
              <a
                href={storeUrl}
                target="_blank"
                rel="noreferrer"
                dir="ltr"
                className="self-start rounded-sm font-mono text-xs leading-4 break-all text-foreground underline-offset-2 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {storeHost}
              </a>
              <span className="text-muted-foreground">
                Links and search results point here, so it stays fixed.
              </span>
            </dd>
          </div>
          {isCountryLocked ? (
            <div className="flex flex-col gap-1.5">
              <dt className="text-xs leading-4 text-muted-foreground">
                Country and currency
              </dt>
              <dd className="flex flex-col gap-1">
                <span className="font-medium text-foreground">
                  {countryLabel}
                </span>
                <span className="text-muted-foreground">
                  Set by the Stripe account, which can't move countries.
                </span>
              </dd>
            </div>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <dt className="text-xs leading-4 text-muted-foreground">
              Languages
            </dt>
            <dd className="font-medium text-foreground">
              {languages
                .filter((language) =>
                  initialValues.locales.includes(language.value),
                )
                .map((language) => language.label)
                .join(", ")}
            </dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}
