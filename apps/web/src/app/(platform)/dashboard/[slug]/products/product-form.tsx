"use client";

import { Badge } from "@skateshop/ui/components/badge";
import { Button } from "@skateshop/ui/components/button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "@skateshop/ui/components/field";
import {
  FileInput,
  FileInputDropzone,
  FileInputItem,
  FileInputItemRemove,
  FileInputList,
  FileInputTrigger,
} from "@skateshop/ui/components/file-input";
import { Input } from "@skateshop/ui/components/input";
import {
  RadioGroup,
  RadioGroupItem,
} from "@skateshop/ui/components/radio-group";
import {
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@skateshop/ui/components/tabs";
import { Textarea } from "@skateshop/ui/components/textarea";
import { useShortcut, useShortcutHint } from "@skateshop/ui/hooks/use-shortcut";
import { ChevronLeftIcon, ImageUpIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type ReactNode,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import type { StoreLanguage } from "@/lib/locales";

import { PendingImagePreview } from "@/components/file-upload-status";
import {
  formatPriceInput,
  getProductSlugError,
  translationField,
} from "@/lib/product-form";
import {
  editProductHandle,
  type ProductHandle,
  renameProductHandle,
} from "@/lib/product-handle";
import { maxProductImageBytes, productImageTypes } from "@/lib/product-images";

import { type ProductFormState, saveProductAction } from "./actions";
import { describeRejectedImages, uploadProductImages } from "./product-images";

export interface ProductFormVariant {
  key: string;
  id?: string;
  name: string;
  sku: string;
  price: string;
  inventory: string;
  loadedInventory?: string;
  isOrdered: boolean;
  names: Partial<Record<string, string>>;
}

export interface ProductFormTranslation {
  name: string;
  slug: string;
  description: string;
}

export interface ProductFormValues {
  status: "draft" | "active" | "archived";
  name: string;
  slug: string;
  description: string;
  variants: ProductFormVariant[];
  translations: Partial<Record<string, ProductFormTranslation>>;
}

interface TranslationState {
  name: string;
  handle: ProductHandle;
  description: string;
}

interface ProductFormProps {
  storeSlug: string;
  productId: string | null;
  currency: string;
  storeUrlPreview: string;
  languages: StoreLanguage[];
  initialLanguage?: string;
  initialValues: ProductFormValues;
  maxImages: number;
  images?: ReactNode;
  collections?: ReactNode;
  archiveAction?: () => Promise<void>;
  restoreAction?: () => Promise<void>;
}

const statusOptions = [
  {
    value: "active",
    label: "Active",
    description: "Shows in the store.",
  },
  {
    value: "draft",
    label: "Draft",
    description: "Hidden while you work on it.",
  },
] as const;

const statusBadges = {
  active: { label: "Active", className: "bg-success/10 text-success" },
  draft: { label: "Draft", className: "bg-muted text-muted-foreground" },
  archived: { label: "Archived", className: "bg-muted text-muted-foreground" },
};

const initialState: ProductFormState = {};

function describedBy(...ids: (string | false | undefined)[]) {
  return ids.filter(Boolean).join(" ") || undefined;
}

function getValuesKey(values: ProductFormValues) {
  return JSON.stringify([
    values.name,
    values.slug,
    values.description,
    values.status,
    values.variants.map((variant) => [
      variant.key,
      variant.name,
      variant.sku,
      variant.price,
      variant.inventory,
      Object.entries(variant.names).filter(([, name]) => name),
    ]),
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
  translations: ProductFormValues["translations"],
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
): ProductFormValues["translations"] {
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

export function ProductForm({
  storeSlug,
  productId,
  currency,
  storeUrlPreview,
  languages,
  initialLanguage,
  initialValues,
  maxImages,
  images,
  collections,
  archiveAction,
  restoreAction,
}: ProductFormProps) {
  const defaultLocale = languages[0]?.locale ?? "en";
  const defaultLanguage = languages[0];
  const [language, setLanguage] = useState(
    languages.some((item) => item.locale === initialLanguage)
      ? (initialLanguage ?? defaultLocale)
      : defaultLocale,
  );
  const [translations, setTranslations] = useState(() =>
    toTranslationStates(initialValues.translations),
  );

  function showLanguage(locale: string) {
    setLanguage(locale);
    const url = new URL(window.location.href);
    url.searchParams.set("language", locale);
    window.history.replaceState(null, "", url);
  }
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const isSavingRef = useRef(false);
  const [savedValues, setSavedValues] = useState(initialValues);
  const [variants, setVariants] = useState(initialValues.variants);
  const [newImages, setNewImages] = useState<File[]>([]);
  const [imageError, setImageError] = useState("");
  const [name, setName] = useState(initialValues.name);
  const [handle, setHandle] = useState<ProductHandle>({
    value: initialValues.slug,
    isEdited: productId !== null,
  });
  const [isHandleTouched, setIsHandleTouched] = useState(false);
  const [touchedHandles, setTouchedHandles] = useState<string[]>([]);
  const [description, setDescription] = useState(initialValues.description);
  const [status, setStatus] = useState(initialValues.status);
  const [state, formAction, isPending] = useActionState(
    async (previous: ProductFormState, formData: FormData) => {
      const result = await saveProductAction(
        storeSlug,
        productId,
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
        if (newImages.length > 0) {
          void uploadProductImages(
            storeSlug,
            result.createdId,
            maxImages,
            newImages,
          ).then(() => router.refresh());
        }
        router.replace(`/dashboard/${storeSlug}/products/${result.createdId}`);
        discardChanges();
        return result;
      }
      if (!result.savedAt) return result;

      const submittedKeys = formData.getAll("variantKey");
      const submittedInventories = formData.getAll("variantInventory");
      const saved = new Map(
        result.variants?.map((variant, index) => [
          submittedKeys[index],
          { ...variant, submittedInventory: submittedInventories[index] },
        ]),
      );
      function applySaved(variant: ProductFormVariant): ProductFormVariant {
        const match = saved.get(variant.key);
        if (!match) return variant;
        const inventory = String(match.inventory);
        return {
          ...variant,
          id: match.id,
          loadedInventory: inventory,
          inventory:
            variant.inventory === match.submittedInventory
              ? inventory
              : variant.inventory,
        };
      }
      setVariants((current) => current.map(applySaved));
      setSavedValues({
        name,
        slug: handle.value,
        description,
        status,
        variants: variants.map(applySaved),
        translations: fromTranslationStates(translations),
      });
      return result;
    },
    initialState,
  );
  const [dismissedState, setDismissedState] = useState<ProductFormState>();
  const nextKey = useRef(variants.length);
  const formId = useId();
  const saveHint = useShortcutHint("mod+s");

  const errors = state === dismissedState ? {} : (state.errors ?? {});
  const isArchived = status === "archived";
  const isNew = productId === null;
  const isDirty =
    newImages.length > 0 ||
    getValuesKey({
      name,
      slug: handle.value,
      description,
      status,
      variants,
      translations: fromTranslationStates(translations),
    }) !== getValuesKey(savedValues);
  const handleError =
    (isHandleTouched ? getProductSlugError(handle.value) : null) ?? errors.slug;
  const title = isNew ? "New product" : savedValues.name || "Untitled product";
  const badge = isNew ? null : statusBadges[savedValues.status];
  const saveStatus = isPending
    ? "Saving…"
    : isDirty
      ? "Unsaved changes"
      : state.savedAt && state !== dismissedState
        ? "Saved"
        : "";

  useShortcut("mod+s", () => formRef.current?.requestSubmit(), {
    when: () => !isPending,
    description: isNew ? "Create product" : "Save product",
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
    if (!invalid) return;
    const [field, index, part] = invalid.split(".");
    const id =
      field === "translations"
        ? `${formId}-${invalid}`
        : field === "variants" && index && part
          ? `${formId}-variant-${index}-${part}`
          : `${formId}-${field}`;
    const target = document.getElementById(id);
    const element =
      (field === "status"
        ? target?.querySelector<HTMLElement>("[role=radio][aria-checked=true]")
        : target) ?? document.getElementById(`${formId}-variants`);
    element?.focus();
  }, [state, formId]);

  function updateVariant(key: string, changes: Partial<ProductFormVariant>) {
    setVariants((current) =>
      current.map((variant) =>
        variant.key === key ? { ...variant, ...changes } : variant,
      ),
    );
  }

  function addVariant() {
    nextKey.current += 1;
    setVariants((current) => [
      ...current,
      {
        key: `new-${nextKey.current}`,
        name: "",
        sku: "",
        price: current.at(-1)?.price ?? "",
        inventory: "0",
        isOrdered: false,
        names: {},
      },
    ]);
  }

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
    setStatus(savedValues.status);
    setVariants(savedValues.variants);
    setTranslations(toTranslationStates(savedValues.translations));
    setNewImages([]);
    setImageError("");
    setDismissedState(state);
  }

  const fieldId = (field: string) => `${formId}-${field}`;
  const variantFieldId = (index: number, part: string) =>
    `${formId}-variant-${index}-${part}`;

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
          placeholder="Classic popsicle deck 8.25″"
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
          rows={6}
          maxLength={5000}
          placeholder="What it’s made of, its size and how it rides. For example: seven-ply Canadian maple, medium concave, 8.25 × 31.9 inches."
          value={description}
          className="min-h-36 resize-y"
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

  const languageTabs = (
    <Tabs
      value={language}
      onValueChange={(value) => {
        if (value) showLanguage(value);
      }}
      className="flex flex-col gap-6"
    >
      <div className="flex flex-col gap-2">
        <TabsList aria-label="Product language" className="self-start">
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

  function renderTranslationFields(item: StoreLanguage) {
    const translation = translations[item.locale];
    const field = (part: Parameters<typeof translationField>[1]) =>
      translationField(item.locale, part);
    const nameError = errors[field("name")];
    const descriptionError = errors[field("description")];
    const slugError =
      (touchedHandles.includes(item.locale) &&
      translation?.name &&
      translation.handle.value
        ? getProductSlugError(translation.handle.value)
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
            rows={6}
            maxLength={5000}
            lang={item.locale}
            dir={item.direction}
            placeholder={showsDefaultText ? description : undefined}
            value={translation?.description ?? ""}
            className="min-h-36 resize-y"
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
            {storeUrlPreview}/{item.locale}/
            <span className="text-foreground">
              {translatedSlug || handle.value || "classic-popsicle-deck"}
            </span>
          </p>
          <FieldError id={fieldId(`${field("slug")}-error`)}>
            {slugError}
          </FieldError>
        </Field>

        <FieldSet>
          <FieldLegend variant="label">
            Variant names in {item.label}
          </FieldLegend>
          <FieldDescription>
            Empty ones show the {defaultLanguage?.label} name.
          </FieldDescription>
          <div className="grid gap-3 sm:grid-cols-2">
            {variants.map((variant, index) => {
              const key = `${field("variantName")}.${index}`;
              const variantError = errors[key];
              return (
                <Field
                  key={variant.key}
                  data-invalid={variantError ? true : undefined}
                >
                  <FieldLabel htmlFor={fieldId(key)}>
                    {variant.name || `Variant ${index + 1}`}
                    <span className="sr-only"> in {item.label}</span>
                  </FieldLabel>
                  <Input
                    id={fieldId(key)}
                    name={field("variantName")}
                    maxLength={80}
                    autoComplete="off"
                    lang={item.locale}
                    dir={item.direction}
                    placeholder={showsDefaultText ? variant.name : undefined}
                    value={variant.names[item.locale] ?? ""}
                    aria-invalid={variantError ? true : undefined}
                    aria-describedby={describedBy(
                      variantError && fieldId(`${key}-error`),
                    )}
                    onChange={(event) =>
                      updateVariant(variant.key, {
                        names: {
                          ...variant.names,
                          [item.locale]: event.target.value,
                        },
                      })
                    }
                  />
                  <FieldError id={fieldId(`${key}-error`)}>
                    {variantError}
                  </FieldError>
                </Field>
              );
            })}
          </div>
        </FieldSet>
      </FieldGroup>
    );
  }

  return (
    <form
      noValidate={languages.length > 1}
      ref={formRef}
      action={formAction}
      onSubmit={(event) => {
        if (event.nativeEvent.submitter?.hasAttribute("formaction")) return;
        if (isSavingRef.current) event.preventDefault();
        isSavingRef.current = true;
      }}
      aria-labelledby={fieldId("title")}
      className="flex flex-col [html:has(&)]:scroll-pt-44 md:[html:has(&)]:scroll-pt-28"
    >
      <input type="hidden" name="defaultLocale" value={defaultLocale} />
      <div className="sticky top-14 z-10 -mx-4 -mt-5 border-b border-border bg-background/90 px-4 backdrop-blur-md sm:-mx-6 sm:px-6 md:top-0 md:-mx-10 md:-mt-7 md:px-10">
        <div className="mx-auto flex max-w-5xl items-center gap-3 py-3 md:py-4">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <Link
              href={`/dashboard/${storeSlug}/products`}
              className="inline-flex items-center gap-0.5 self-start rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <ChevronLeftIcon
                aria-hidden="true"
                className="size-4 rtl:rotate-180"
              />
              Products
            </Link>
            <div className="flex min-w-0 items-center gap-2">
              <h1
                id={fieldId("title")}
                className="truncate text-xl leading-7 font-semibold tracking-tight md:text-2xl md:leading-7.5"
              >
                {title}
              </h1>
              {badge && (
                <Badge className={badge.className}>{badge.label}</Badge>
              )}
            </div>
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
                      : translationField(language, "name"),
                  ),
                )
                ?.focus();
            }}
          >
            Discard
          </Button>
          <Button
            type="submit"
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
        <div className="flex min-w-0 flex-col gap-10 lg:col-start-1">
          {errors.form && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
            >
              {errors.form}
            </p>
          )}
          {languages.length > 1 ? languageTabs : defaultFields}

          {images ?? (
            <FieldSet>
              <FieldLegend>Images</FieldLegend>
              <FieldDescription>
                The first image shows in the store's product list. They upload
                when you create the product.
              </FieldDescription>
              <FileInput
                multiple
                className="flex flex-col gap-4"
                value={newImages}
                accept={[...productImageTypes]}
                maxSize={maxProductImageBytes}
                maxFiles={maxImages}
                disabled={isPending}
                onValueChange={(files) => {
                  setNewImages(files);
                  setImageError("");
                }}
                onReject={(rejected) =>
                  setImageError(describeRejectedImages(rejected))
                }
              >
                <FileInputList
                  aria-label="Images to upload"
                  className="grid grid-cols-2 gap-4 empty:hidden sm:grid-cols-3"
                >
                  <FileInputItem className="relative aspect-square overflow-hidden rounded-xl border bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring">
                    {({ file, index }) => (
                      <>
                        <PendingImagePreview file={file} />
                        {index === 0 && (
                          <span className="absolute inset-s-2 top-2 rounded-md bg-background/90 px-1.5 py-0.5 text-xs font-medium">
                            Main
                          </span>
                        )}
                        <FileInputItemRemove className="absolute inset-e-2 top-2 flex size-7 items-center justify-center rounded-md bg-background/90 text-foreground transition-colors hover:bg-background focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                          <XIcon aria-hidden="true" className="size-4" />
                        </FileInputItemRemove>
                      </>
                    )}
                  </FileInputItem>
                </FileInputList>
                <FileInputDropzone>
                  <ImageUpIcon
                    aria-hidden="true"
                    className="size-6 text-muted-foreground"
                  />
                  <p>Drop images here.</p>
                  <FileInputTrigger>Choose images</FileInputTrigger>
                  <p className="text-muted-foreground">
                    JPEG, PNG, WebP or AVIF, up to 4 MB each.{" "}
                    <span className="whitespace-nowrap">
                      {maxImages - newImages.length} of {maxImages} left.
                    </span>
                  </p>
                </FileInputDropzone>
              </FileInput>
              {imageError && (
                <p role="alert" className="text-sm text-destructive">
                  {imageError}
                </p>
              )}
            </FieldSet>
          )}
        </div>

        <aside
          aria-label="Product settings"
          className="flex flex-col gap-8 lg:col-start-2 lg:row-start-1"
        >
          {isArchived ? (
            <FieldSet>
              <FieldLegend>Status</FieldLegend>
              <input type="hidden" name="status" value="archived" />
              <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed p-4">
                <p className="text-sm text-muted-foreground">
                  This product is archived, so the store doesn't show it.
                </p>
                {restoreAction && (
                  <Button
                    type="submit"
                    variant="outline"
                    formAction={restoreAction}
                    formNoValidate
                    disabled={isDirty || isPending}
                    aria-describedby={describedBy(
                      isDirty && fieldId("unsaved-hint"),
                    )}
                  >
                    Restore as draft
                  </Button>
                )}
                {isDirty && (
                  <p
                    id={fieldId("unsaved-hint")}
                    className="text-sm text-muted-foreground"
                  >
                    Save or discard your changes first.
                  </p>
                )}
              </div>
            </FieldSet>
          ) : (
            <FieldSet data-invalid={errors.status ? true : undefined}>
              <FieldLegend id={fieldId("status-legend")}>Status</FieldLegend>
              <RadioGroup
                id={fieldId("status")}
                name="status"
                value={status}
                aria-labelledby={fieldId("status-legend")}
                aria-describedby={describedBy(
                  fieldId("status-description"),
                  errors.status && fieldId("status-error"),
                )}
                onValueChange={(value) => {
                  if (value === "draft" || value === "active") {
                    setStatus(value);
                  }
                }}
              >
                {statusOptions.map((option) => (
                  <FieldLabel
                    key={option.value}
                    htmlFor={fieldId(`status-${option.value}`)}
                    className="w-full"
                  >
                    <Field orientation="horizontal">
                      <FieldContent>
                        <FieldTitle>
                          {option.value === "active" && (
                            <span
                              aria-hidden="true"
                              className="size-1.5 rounded-full bg-success"
                            />
                          )}
                          {option.label}
                        </FieldTitle>
                        <FieldDescription>
                          {option.description}
                        </FieldDescription>
                      </FieldContent>
                      <RadioGroupItem
                        id={fieldId(`status-${option.value}`)}
                        value={option.value}
                      />
                    </Field>
                  </FieldLabel>
                ))}
              </RadioGroup>
              <FieldDescription id={fieldId("status-description")}>
                Only active products show in the store.
              </FieldDescription>
              <FieldError id={fieldId("status-error")}>
                {errors.status}
              </FieldError>
            </FieldSet>
          )}

          <Field data-invalid={handleError ? true : undefined}>
            <FieldLabel htmlFor={fieldId("slug")}>URL handle</FieldLabel>
            <Input
              id={fieldId("slug")}
              name="slug"
              required
              maxLength={100}
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              dir="ltr"
              placeholder="classic-popsicle-deck"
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
              {storeUrlPreview}/
              <span className="text-foreground">
                {handle.value || "classic-popsicle-deck"}
              </span>
            </p>
            <FieldError id={fieldId("slug-error")}>{handleError}</FieldError>
          </Field>
          {collections}
        </aside>

        <FieldSet
          data-invalid={errors.variants ? true : undefined}
          className="min-w-0 lg:col-start-1 lg:row-start-2"
        >
          <FieldLegend>Variants</FieldLegend>
          <FieldDescription>
            Each size or color with its own price and stock. Prices are in{" "}
            {currency.toUpperCase()}.
          </FieldDescription>
          {errors.variants && (
            <p
              id={fieldId("variants")}
              tabIndex={-1}
              role="alert"
              className="text-sm text-destructive"
            >
              {errors.variants}
            </p>
          )}
          <ol className="flex flex-col gap-4">
            {variants.map((variant, index) => {
              const error = (part: string) =>
                errors[`variants.${index}.${part}`];
              return (
                <li
                  key={variant.key}
                  role="group"
                  aria-label={`Variant ${index + 1}${variant.name ? `, ${variant.name}` : ""}`}
                  className="grid grid-cols-2 gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-start"
                >
                  <input type="hidden" name="variantKey" value={variant.key} />
                  <input
                    type="hidden"
                    name="variantId"
                    value={variant.id ?? ""}
                  />
                  <input
                    type="hidden"
                    name="variantLoadedInventory"
                    value={variant.loadedInventory ?? ""}
                  />
                  {(
                    [
                      {
                        part: "name",
                        label: "Variant",
                        input: "variantName",
                        placeholder: "8.25″",
                      },
                      {
                        part: "sku",
                        label: "SKU",
                        input: "variantSku",
                        placeholder: "Optional",
                      },
                      {
                        part: "price",
                        label: "Price",
                        input: "variantPrice",
                        placeholder: formatPriceInput(0, currency),
                      },
                      {
                        part: "inventory",
                        label: "Stock",
                        input: "variantInventory",
                        placeholder: "0",
                      },
                    ] as const
                  ).map(({ part, label, input, placeholder }) => (
                    <Field
                      key={part}
                      data-invalid={error(part) ? true : undefined}
                      className={
                        part === "name" ? "col-span-2 sm:col-span-1" : undefined
                      }
                    >
                      <FieldLabel htmlFor={variantFieldId(index, part)}>
                        {label}
                      </FieldLabel>
                      <Input
                        id={variantFieldId(index, part)}
                        name={input}
                        required={part !== "sku"}
                        inputMode={
                          part === "price"
                            ? "decimal"
                            : part === "inventory"
                              ? "numeric"
                              : undefined
                        }
                        placeholder={placeholder}
                        autoComplete="off"
                        autoCapitalize={
                          part === "sku" ? "characters" : undefined
                        }
                        spellCheck={part === "name" ? undefined : false}
                        lang={part === "name" ? defaultLocale : undefined}
                        dir={
                          part === "name"
                            ? defaultLanguage?.direction
                            : undefined
                        }
                        value={variant[part]}
                        className={
                          part === "price" || part === "inventory"
                            ? "tabular-nums"
                            : undefined
                        }
                        aria-invalid={error(part) ? true : undefined}
                        aria-describedby={describedBy(
                          error(part) && `${variantFieldId(index, part)}-error`,
                        )}
                        onChange={(event) =>
                          updateVariant(variant.key, {
                            [part]: event.target.value,
                          })
                        }
                      />
                      <FieldError id={`${variantFieldId(index, part)}-error`}>
                        {error(part)}
                      </FieldError>
                    </Field>
                  ))}
                  <div className="col-span-2 flex justify-end sm:col-span-1 sm:pt-6">
                    {variant.isOrdered ? (
                      <p className="max-w-24 py-1 text-end text-xs text-muted-foreground">
                        Ordered, so it can't be removed
                      </p>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={variants.length === 1}
                        aria-label={`Remove variant ${variant.name || index + 1}`}
                        onClick={() => {
                          setVariants((current) =>
                            current.filter((item) => item.key !== variant.key),
                          );
                          document
                            .getElementById(fieldId("add-variant"))
                            ?.focus();
                        }}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          <div>
            <Button
              id={fieldId("add-variant")}
              type="button"
              variant="outline"
              onClick={addVariant}
            >
              Add variant
            </Button>
          </div>
        </FieldSet>

        {archiveAction && !isArchived && (
          <div className="flex flex-col items-start gap-3 border-t pt-6 lg:col-start-2 lg:row-start-2 lg:self-start">
            <div className="flex flex-col gap-1">
              <h2 className="text-sm font-medium">Archive product</h2>
              <p className="text-sm text-muted-foreground">
                The store stops showing it. Past orders keep their details, and
                you can restore it later.
              </p>
            </div>
            <Button
              type="submit"
              variant="destructive"
              formAction={archiveAction}
              disabled={isDirty || isPending}
              aria-describedby={describedBy(isDirty && fieldId("unsaved-hint"))}
              formNoValidate
            >
              Archive
            </Button>
            {isDirty && (
              <p
                id={fieldId("unsaved-hint")}
                className="text-sm text-muted-foreground"
              >
                Save or discard your changes first.
              </p>
            )}
          </div>
        )}
      </div>
    </form>
  );
}
