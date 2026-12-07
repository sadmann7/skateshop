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
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";
import {
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@skateshop/ui/components/tabs";
import { Textarea } from "@skateshop/ui/components/textarea";
import { useShortcut, useShortcutHint } from "@skateshop/ui/hooks/use-shortcut";
import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type ReactNode,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";

import type { StoreLanguage } from "@/lib/locales";

import {
  collectionTranslationField,
  getCollectionSlugError,
  maxCollectionDescription,
} from "@/lib/collection-form";
import {
  editProductHandle,
  type ProductHandle,
  renameProductHandle,
} from "@/lib/product-handle";

import { type CollectionFormState, saveCollectionAction } from "./actions";

export interface CollectionFormText {
  name: string;
  slug: string;
  description: string;
}

export interface CollectionFormValues extends CollectionFormText {
  translations: Partial<Record<string, CollectionFormText>>;
}

interface TranslationState {
  name: string;
  handle: ProductHandle;
  description: string;
}

interface CollectionFormProps {
  storeSlug: string;
  collectionId: string | null;
  storeUrlPreview: string;
  languages: StoreLanguage[];
  initialLanguage?: string;
  initialValues: CollectionFormValues;
  products?: ReactNode;
  deleteAction?: () => Promise<void>;
}

const initialState: CollectionFormState = {};
const namePlaceholder = "Street decks";
const handlePlaceholder = "street-decks";

function describedBy(...ids: (string | false | undefined)[]) {
  return ids.filter(Boolean).join(" ") || undefined;
}

function getValuesKey(values: CollectionFormValues) {
  return JSON.stringify([
    values.name,
    values.slug,
    values.description,
    Object.entries(values.translations)
      .filter(
        ([, translation]) =>
          translation?.name || translation?.slug || translation?.description,
      )
      .map(([locale, translation]) => [
        locale,
        translation?.name,
        translation?.slug,
        translation?.description,
      ]),
  ]);
}

function toTranslationStates(
  translations: CollectionFormValues["translations"],
): Partial<Record<string, TranslationState>> {
  return Object.fromEntries(
    Object.entries(translations).map(([locale, translation]) => [
      locale,
      translation && {
        name: translation.name,
        description: translation.description,
        handle: {
          value: translation.slug,
          isEdited: Boolean(translation.slug),
        },
      },
    ]),
  );
}

function fromTranslationStates(
  translations: Partial<Record<string, TranslationState>>,
): CollectionFormValues["translations"] {
  return Object.fromEntries(
    Object.entries(translations).map(([locale, translation]) => [
      locale,
      translation && {
        name: translation.name,
        slug: translation.handle.value,
        description: translation.description,
      },
    ]),
  );
}

function getErrorLocale(key: string, defaultLocale: string) {
  const [field, locale] = key.split(".");
  if (field === "translations") return locale;
  if (field === "name" || field === "description") return defaultLocale;
  return undefined;
}

export function CollectionForm({
  storeSlug,
  collectionId,
  storeUrlPreview,
  languages,
  initialLanguage,
  initialValues,
  products,
  deleteAction,
}: CollectionFormProps) {
  const defaultLanguage = languages[0];
  const defaultLocale = defaultLanguage?.locale ?? "en";
  const [language, setLanguage] = useState(
    languages.some((item) => item.locale === initialLanguage)
      ? (initialLanguage ?? defaultLocale)
      : defaultLocale,
  );
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const isSavingRef = useRef(false);
  const [savedValues, setSavedValues] = useState(initialValues);
  const [name, setName] = useState(initialValues.name);
  const [handle, setHandle] = useState<ProductHandle>({
    value: initialValues.slug,
    isEdited: collectionId !== null,
  });
  const [isHandleTouched, setIsHandleTouched] = useState(false);
  const [touchedHandles, setTouchedHandles] = useState<string[]>([]);
  const [description, setDescription] = useState(initialValues.description);
  const [translations, setTranslations] = useState(() =>
    toTranslationStates(initialValues.translations),
  );
  const [isDeleting, startDeleting] = useTransition();

  function showLanguage(locale: string) {
    setLanguage(locale);
    const url = new URL(window.location.href);
    url.searchParams.set("language", locale);
    window.history.replaceState(null, "", url);
  }

  const [state, formAction, isPending] = useActionState(
    async (previous: CollectionFormState, formData: FormData) => {
      const result = await saveCollectionAction(
        storeSlug,
        collectionId,
        previous,
        formData,
      ).finally(() => {
        isSavingRef.current = false;
      });
      const firstError = Object.keys(result.errors ?? {})[0];
      const errorLocale =
        firstError && getErrorLocale(firstError, defaultLocale);
      if (errorLocale) showLanguage(errorLocale);
      if (result.createdId) {
        discardChanges();
        router.replace(
          `/dashboard/${storeSlug}/collections/${result.createdId}`,
        );
        return result;
      }
      if (result.savedAt) {
        setSavedValues({
          name,
          slug: handle.value,
          description,
          translations: fromTranslationStates(translations),
        });
      }
      return result;
    },
    initialState,
  );
  const [dismissedState, setDismissedState] = useState<CollectionFormState>();
  const formId = useId();
  const saveHint = useShortcutHint("mod+s");

  const errors = state === dismissedState ? {} : (state.errors ?? {});
  const isNew = collectionId === null;
  const isDirty =
    getValuesKey({
      name,
      slug: handle.value,
      description,
      translations: fromTranslationStates(translations),
    }) !== getValuesKey(savedValues);
  const handleError =
    (isHandleTouched ? getCollectionSlugError(handle.value) : null) ??
    errors.slug;
  const title = isNew
    ? "New collection"
    : savedValues.name || "Untitled collection";
  const saveStatus = isPending
    ? "Saving…"
    : isDirty
      ? "Unsaved changes"
      : state.savedAt && state !== dismissedState
        ? "Saved"
        : "";

  useShortcut("mod+s", () => formRef.current?.requestSubmit(), {
    when: () => !isPending,
    description: isNew ? "Create collection" : "Save collection",
  });

  useEffect(() => {
    if (!isDirty) return;
    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey) return;
      if (event.shiftKey || event.altKey) return;
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a[href]")
          : null;
      if (!link || link.target === "_blank" || link.hasAttribute("download")) {
        return;
      }
      if (
        window.confirm("Leave this page? Your unsaved changes will be lost.")
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [isDirty]);

  useEffect(() => {
    const invalid = Object.keys(state.errors ?? {})[0];
    if (!invalid || invalid === "form") return;
    document.getElementById(`${formId}-${invalid}`)?.focus();
  }, [state, formId]);

  function updateTranslation(
    locale: string,
    changes: (current: TranslationState) => Partial<TranslationState>,
  ) {
    setTranslations((current) => {
      const translation = current[locale] ?? {
        name: "",
        description: "",
        handle: { value: "", isEdited: false },
      };
      return {
        ...current,
        [locale]: { ...translation, ...changes(translation) },
      };
    });
  }

  function discardChanges() {
    setName(savedValues.name);
    setHandle({ value: savedValues.slug, isEdited: !isNew });
    setIsHandleTouched(false);
    setTouchedHandles([]);
    setDescription(savedValues.description);
    setTranslations(toTranslationStates(savedValues.translations));
    setDismissedState(state);
  }

  const fieldId = (field: string) => `${formId}-${field}`;

  const defaultFields = (
    <FieldGroup>
      <Field data-invalid={errors.name ? true : undefined}>
        <FieldLabel htmlFor={fieldId("name")}>Name</FieldLabel>
        <Input
          id={fieldId("name")}
          name="name"
          required={language === defaultLocale}
          lang={defaultLocale}
          dir={defaultLanguage?.direction}
          maxLength={120}
          autoComplete="off"
          placeholder={namePlaceholder}
          value={name}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={describedBy(errors.name && fieldId("name-error"))}
          onChange={(event) => {
            setName(event.target.value);
            setHandle((current) =>
              renameProductHandle(current, event.target.value),
            );
          }}
        />
        <FieldError id={fieldId("name-error")}>{errors.name}</FieldError>
      </Field>

      <Field data-invalid={errors.description ? true : undefined}>
        <FieldLabel htmlFor={fieldId("description")}>Description</FieldLabel>
        <Textarea
          id={fieldId("description")}
          name="description"
          lang={defaultLocale}
          dir={defaultLanguage?.direction}
          rows={4}
          maxLength={maxCollectionDescription}
          placeholder="Shows above the products on the collection's page."
          value={description}
          className="min-h-24 resize-y"
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={describedBy(
            errors.description && fieldId("description-error"),
          )}
          onChange={(event) => setDescription(event.target.value)}
        />
        <FieldError id={fieldId("description-error")}>
          {errors.description}
        </FieldError>
      </Field>
    </FieldGroup>
  );

  function renderTranslationFields(item: StoreLanguage) {
    const translation = translations[item.locale];
    const field = (part: Parameters<typeof collectionTranslationField>[1]) =>
      collectionTranslationField(item.locale, part);
    const nameError = errors[field("name")];
    const descriptionError = errors[field("description")];
    const slugError =
      (touchedHandles.includes(item.locale) &&
      translation?.name &&
      translation.handle.value
        ? getCollectionSlugError(translation.handle.value)
        : null) ?? errors[field("slug")];
    const translatedSlug = translation?.handle.value ?? "";
    const showsDefaultText = item.direction === defaultLanguage?.direction;

    return (
      <FieldGroup>
        {!savedValues.translations[item.locale]?.name && !translation?.name && (
          <div className="flex items-start gap-2.5 rounded-[10px] bg-warning/14 px-3 py-2.5 text-[0.8125rem] leading-4.5 text-foreground">
            <span
              aria-hidden="true"
              className="mt-1.5 size-1.5 shrink-0 rounded-full bg-warning"
            />
            <p>
              Not translated yet, so {item.label} shoppers see the{" "}
              {defaultLanguage?.label} name and description. Add a name to
              start.
            </p>
          </div>
        )}

        <Field data-invalid={nameError ? true : undefined}>
          <FieldLabel htmlFor={fieldId(field("name"))}>
            Name in {item.label}
          </FieldLabel>
          <Input
            id={fieldId(field("name"))}
            name={field("name")}
            maxLength={120}
            autoComplete="off"
            lang={item.locale}
            dir={item.direction}
            placeholder={showsDefaultText ? name : undefined}
            value={translation?.name ?? ""}
            aria-invalid={nameError ? true : undefined}
            aria-describedby={describedBy(
              nameError && fieldId(`${field("name")}-error`),
            )}
            onChange={(event) => {
              const value = event.target.value;
              updateTranslation(item.locale, (current) => ({
                name: value,
                handle: renameProductHandle(current.handle, value),
              }));
            }}
          />
          <FieldError id={fieldId(`${field("name")}-error`)}>
            {nameError}
          </FieldError>
        </Field>

        <Field data-invalid={descriptionError ? true : undefined}>
          <FieldLabel htmlFor={fieldId(field("description"))}>
            Description in {item.label}
          </FieldLabel>
          <Textarea
            id={fieldId(field("description"))}
            name={field("description")}
            rows={4}
            maxLength={maxCollectionDescription}
            lang={item.locale}
            dir={item.direction}
            placeholder={showsDefaultText ? description : undefined}
            value={translation?.description ?? ""}
            className="min-h-24 resize-y"
            aria-invalid={descriptionError ? true : undefined}
            aria-describedby={describedBy(
              descriptionError && fieldId(`${field("description")}-error`),
            )}
            onChange={(event) => {
              const value = event.target.value;
              updateTranslation(item.locale, () => ({ description: value }));
            }}
          />
          <FieldError id={fieldId(`${field("description")}-error`)}>
            {descriptionError}
          </FieldError>
        </Field>

        <Field data-invalid={slugError ? true : undefined}>
          <FieldLabel htmlFor={fieldId(field("slug"))}>
            URL handle in {item.label}
          </FieldLabel>
          <Input
            id={fieldId(field("slug"))}
            name={field("slug")}
            maxLength={100}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            dir="ltr"
            placeholder={handle.value}
            value={translatedSlug}
            className="font-mono"
            aria-invalid={slugError ? true : undefined}
            aria-describedby={describedBy(
              fieldId(`${field("slug")}-preview`),
              slugError && fieldId(`${field("slug")}-error`),
            )}
            onChange={(event) => {
              const value = event.target.value;
              updateTranslation(item.locale, () => ({
                handle: editProductHandle(value),
              }));
            }}
            onBlur={() =>
              setTouchedHandles((current) => [...current, item.locale])
            }
          />
          <p
            id={fieldId(`${field("slug")}-preview`)}
            dir="ltr"
            className="font-mono text-xs leading-5 break-all text-muted-foreground"
          >
            <span className="sr-only">Store link: </span>
            {storeUrlPreview}/{item.locale}/collections/
            <span className="text-foreground">
              {translatedSlug || handle.value || handlePlaceholder}
            </span>
          </p>
          <FieldError id={fieldId(`${field("slug")}-error`)}>
            {slugError}
          </FieldError>
        </Field>
      </FieldGroup>
    );
  }

  const languageTabs = (
    <Tabs
      value={language}
      onValueChange={(value) => {
        if (value) showLanguage(value);
      }}
      className="flex flex-col gap-6"
    >
      <div className="flex flex-col gap-2">
        <TabsList aria-label="Collection language" className="self-start">
          {languages.map((item) => {
            const isMissing =
              item.locale !== defaultLocale &&
              !savedValues.translations[item.locale]?.name;
            return (
              <TabsTab
                key={item.locale}
                value={item.locale}
                aria-label={
                  isMissing ? `${item.label}, not translated` : undefined
                }
              >
                {item.label}
                {item.locale === defaultLocale && (
                  <span className="text-xs font-normal text-muted-foreground">
                    Default
                  </span>
                )}
                {isMissing && (
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full bg-warning"
                  />
                )}
              </TabsTab>
            );
          })}
        </TabsList>
        <p className="text-sm text-muted-foreground">
          Shoppers see the language they pick. Anything left empty shows the{" "}
          {defaultLanguage?.label} text.
        </p>
      </div>
      <TabsPanel value={defaultLocale} keepMounted>
        {defaultFields}
      </TabsPanel>
      {languages.slice(1).map((item) => (
        <TabsPanel key={item.locale} value={item.locale} keepMounted>
          {renderTranslationFields(item)}
        </TabsPanel>
      ))}
    </Tabs>
  );

  const formElementId = fieldId("form");

  return (
    <div className="flex flex-col [html:has(&)]:scroll-pt-44 md:[html:has(&)]:scroll-pt-28">
      <div className="sticky top-14 z-10 -mx-4 -mt-5 border-b border-border bg-background/90 px-4 backdrop-blur-md sm:-mx-6 sm:px-6 md:top-0 md:-mx-10 md:-mt-7 md:px-10">
        <div className="mx-auto flex max-w-5xl items-center gap-3 py-3 md:py-4">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <Link
              href={`/dashboard/${storeSlug}/collections`}
              className="inline-flex items-center gap-0.5 self-start rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <ChevronLeftIcon
                aria-hidden="true"
                className="size-4 rtl:rotate-180"
              />
              Collections
            </Link>
            <h1
              id={fieldId("title")}
              className="truncate text-xl leading-7 font-semibold tracking-tight md:text-2xl md:leading-7.5"
            >
              {title}
            </h1>
          </div>
          <p
            role="status"
            className="sr-only text-sm text-muted-foreground sm:not-sr-only sm:flex sm:items-center sm:gap-1.5"
          >
            {saveStatus === "Unsaved changes" && (
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-warning"
              />
            )}
            {saveStatus}
          </p>
          <Button
            type="button"
            variant="outline"
            disabled={!isDirty || isPending}
            onClick={() => {
              discardChanges();
              document
                .getElementById(
                  fieldId(
                    language === defaultLocale
                      ? "name"
                      : collectionTranslationField(language, "name"),
                  ),
                )
                ?.focus();
            }}
          >
            Discard
          </Button>
          <Button
            type="submit"
            form={formElementId}
            disabled={isPending}
            aria-keyshortcuts={saveHint.ariaKeyshortcuts}
            className="relative"
          >
            {isNew ? "Create" : "Save"}
            <kbd
              aria-hidden="true"
              className="hidden font-sans text-xs text-primary-foreground/60 md:inline"
            >
              {saveHint.text}
            </kbd>
            {isDirty && (
              <span
                aria-hidden="true"
                className="absolute -inset-e-1 -top-1 size-2.5 rounded-full border-2 border-background bg-warning sm:hidden"
              />
            )}
          </Button>
        </div>
      </div>

      <div className="mx-auto grid w-full max-w-5xl gap-10 pt-6 md:pt-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-x-12">
        <form
          id={formElementId}
          noValidate={languages.length > 1}
          ref={formRef}
          action={formAction}
          onSubmit={(event) => {
            if (isSavingRef.current) event.preventDefault();
            isSavingRef.current = true;
          }}
          aria-labelledby={fieldId("title")}
          className="flex min-w-0 flex-col gap-10 lg:col-start-1 lg:row-start-1"
        >
          <input type="hidden" name="defaultLocale" value={defaultLocale} />
          {errors.form && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
            >
              {errors.form}
            </p>
          )}
          {languages.length > 1 ? languageTabs : defaultFields}
        </form>

        <Field
          data-invalid={handleError ? true : undefined}
          className="h-fit lg:col-start-2 lg:row-start-1"
        >
          <FieldLabel htmlFor={fieldId("slug")}>URL handle</FieldLabel>
          <Input
            id={fieldId("slug")}
            form={formElementId}
            name="slug"
            required
            maxLength={100}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            dir="ltr"
            placeholder={handlePlaceholder}
            value={handle.value}
            className="font-mono"
            aria-invalid={handleError ? true : undefined}
            aria-describedby={describedBy(
              fieldId("slug-preview"),
              handleError && fieldId("slug-error"),
            )}
            onChange={(event) =>
              setHandle(editProductHandle(event.target.value))
            }
            onBlur={() => setIsHandleTouched(true)}
          />
          <p
            id={fieldId("slug-preview")}
            dir="ltr"
            translate="no"
            className="font-mono text-xs leading-5 break-all text-muted-foreground"
          >
            <span className="sr-only">Store link: </span>
            {storeUrlPreview}/collections/
            <span className="text-foreground">
              {handle.value || handlePlaceholder}
            </span>
          </p>
          <FieldError id={fieldId("slug-error")}>{handleError}</FieldError>
        </Field>

        <div className="min-w-0 lg:col-start-1 lg:row-start-2">
          {products ?? (
            <FieldSet className="min-w-0">
              <FieldLegend>Products</FieldLegend>
              <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                Create the collection first, then add products to it.
              </p>
            </FieldSet>
          )}
        </div>

        {deleteAction && (
          <FieldSet className="h-fit lg:col-start-2 lg:row-start-2">
            <FieldLegend variant="label">Delete collection</FieldLegend>
            <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed p-4">
              <p className="text-sm text-muted-foreground">
                Its products stay in the store. Links to the collection stop
                working.
              </p>
              <AlertDialog dismissible={!isDeleting}>
                <AlertDialogTrigger
                  render={
                    <Button type="button" variant="destructive" size="sm" />
                  }
                >
                  Delete collection
                </AlertDialogTrigger>
                <AlertDialogBackdrop />
                <AlertDialogContent>
                  <div className="flex flex-col gap-1.5">
                    <AlertDialogTitle>
                      Delete {savedValues.name || "this collection"}?
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      Shoppers can no longer browse it. The products in it stay
                      in the store.
                    </AlertDialogDescription>
                  </div>
                  <div className="flex justify-end gap-2">
                    <AlertDialogClose
                      render={
                        <Button
                          type="button"
                          variant="outline"
                          disabled={isDeleting}
                        />
                      }
                    >
                      Cancel
                    </AlertDialogClose>
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={isDeleting}
                      onClick={() =>
                        startDeleting(async () => {
                          await deleteAction();
                        })
                      }
                    >
                      {isDeleting ? "Deleting…" : "Delete"}
                    </Button>
                  </div>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </FieldSet>
        )}
      </div>
    </div>
  );
}
