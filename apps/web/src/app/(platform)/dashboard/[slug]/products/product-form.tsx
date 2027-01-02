"use client";

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@skateshop/ui/components/alert-dialog";
import { Button } from "@skateshop/ui/components/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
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
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@skateshop/ui/components/select";
import {
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@skateshop/ui/components/tabs";
import { Textarea } from "@skateshop/ui/components/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@skateshop/ui/components/tooltip";
import { useShortcut, useShortcutHint } from "@skateshop/ui/hooks/use-shortcut";
import { cn } from "@skateshop/ui/lib/utils";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowUpRightIcon,
  CircleCheckIcon,
  EllipsisIcon,
  ImageUpIcon,
  LockIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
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
import { flushSync } from "react-dom";

import type { StoreLanguage } from "@/lib/locales";

import { PendingImagePreview } from "@/components/file-upload-status";
import { TooltipButton } from "@/components/tooltip-button";
import { VariantName } from "@/components/variant-name";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { formatPrice } from "@/lib/format";
import {
  formatPriceInput,
  getProductSlugError,
  maxOptionTextLength,
  parsePrice,
  translationField,
} from "@/lib/product-form";
import {
  editProductHandle,
  type ProductHandle,
  renameProductHandle,
} from "@/lib/product-handle";
import { maxProductImageBytes, productImageTypes } from "@/lib/product-images";
import {
  getVariantLabel,
  type OptionDraft,
  type OptionVariant,
  syncOptionVariants,
  toFirstOption,
} from "@/lib/product-options";

import { type ProductFormState, saveProductAction } from "./actions";
import { describeRejectedImages, uploadProductImages } from "./product-images";
import { ProductOptions } from "./product-options";
import { SearchListingFields } from "./search-listing";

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
  optionValues: Partial<Record<string, string>>;
}

export interface ProductFormTranslation {
  name: string;
  slug: string;
  description: string;
  seoTitle: string;
  seoDescription: string;
}

export interface ProductFormValues {
  status: "draft" | "active" | "archived";
  name: string;
  slug: string;
  description: string;
  seoTitle: string;
  seoDescription: string;
  variants: ProductFormVariant[];
  options: OptionDraft[];
  translations: Partial<Record<string, ProductFormTranslation>>;
}

interface TranslationState {
  name: string;
  handle: ProductHandle;
  description: string;
  seoTitle: string;
  seoDescription: string;
}

interface ProductFormProps {
  storeSlug: string;
  storeName: string;
  productId: string | null;
  currency: string;
  storeUrlPreview: string;
  languages: StoreLanguage[];
  initialLanguage?: string;
  initialValues: ProductFormValues;
  maxImages: number;
  images?: ReactNode;
  storeProductUrl?: string;
  collections?: ReactNode;
  hasShippingRates?: boolean;
  canAcceptPayments?: boolean;
  canManagePayments?: boolean;
  isJustCreated?: boolean;
  archiveAction?: () => Promise<void>;
  restoreAction?: () => Promise<void>;
}

const statusOptions = [
  { value: "active", label: "Active" },
  { value: "draft", label: "Draft" },
] as const;

const statusDots = {
  active: "bg-success",
  draft: "bg-muted-foreground",
  archived: "border border-muted-foreground",
};

const statusLabels = {
  active: "Active",
  draft: "Draft",
  archived: "Archived",
};

function StatusDot({ status }: { status: keyof typeof statusDots }) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-1.5 shrink-0 rounded-full", statusDots[status])}
    />
  );
}

function formatAmount(amount: number, currency: string) {
  return formatPrice(amount, currency, "en");
}

const initialState: ProductFormState = {};

function describedBy(...ids: (string | false | undefined)[]) {
  return ids.filter(Boolean).join(" ") || undefined;
}

function getValuesKey(values: ProductFormValues) {
  return JSON.stringify([
    values.name,
    values.slug,
    values.description,
    values.seoTitle,
    values.seoDescription,
    values.status,
    values.variants.map((variant) => [
      variant.key,
      variant.name,
      variant.sku,
      variant.price,
      variant.inventory,
      Object.entries(variant.names).filter(([, name]) => name),
      variant.optionValues,
    ]),
    values.options.map((option) => [
      option.key,
      option.name,
      Object.entries(option.names).filter(([, name]) => name),
      option.values.map((value) => [
        value.key,
        value.value,
        Object.entries(value.names).filter(([, name]) => name),
      ]),
    ]),
    Object.entries(values.translations)
      .filter(
        ([, translation]) =>
          translation?.name ||
          translation?.slug ||
          translation?.description ||
          translation?.seoTitle ||
          translation?.seoDescription,
      )
      .map(([locale, translation]) => [
        locale,
        translation?.name,
        translation?.slug,
        translation?.description,
        translation?.seoTitle,
        translation?.seoDescription,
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
        seoTitle: translation.seoTitle,
        seoDescription: translation.seoDescription,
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
        seoTitle: translation.seoTitle,
        seoDescription: translation.seoDescription,
      },
    ]),
  );
}

function getErrorLocale(key: string, defaultLocale: string) {
  const [field, locale] = key.split(".");
  if (field === "translations") return locale;
  if (
    field === "name" ||
    field === "description" ||
    field === "seoTitle" ||
    field === "seoDescription"
  ) {
    return defaultLocale;
  }
  return undefined;
}

const inlineLinkClassName =
  "rounded-sm font-medium text-foreground underline decoration-1 underline-offset-2 transition-colors hover:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

function CreatedNotice({
  isActive,
  hasStock,
  canAcceptPayments,
  canManagePayments,
  storeSlug,
  storeProductUrl,
  onShowStatus,
  onDismiss,
}: {
  isActive: boolean;
  hasStock: boolean;
  canAcceptPayments: boolean;
  canManagePayments: boolean;
  storeSlug: string;
  storeProductUrl?: string;
  onShowStatus: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-lg border border-border bg-card px-4 py-3"
    >
      <CircleCheckIcon
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0 text-success"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[0.8125rem] leading-5">
        <p className="font-medium text-foreground">Product created</p>
        {isActive ? (
          <p className="text-muted-foreground">
            It&apos;s in your store now.{" "}
            {!canAcceptPayments && !canManagePayments ? (
              "Buyers can't order it until the store's owner sets up payments. "
            ) : !canAcceptPayments ? (
              <>
                Buyers can&apos;t order it until you{" "}
                <Link
                  href={`/dashboard/${storeSlug}/payments`}
                  className={inlineLinkClassName}
                >
                  set up payments
                </Link>
                .{" "}
              </>
            ) : !hasStock ? (
              "It shows as sold out until you add stock. "
            ) : null}
            {storeProductUrl ? (
              <a
                href={storeProductUrl}
                target="_blank"
                rel="noreferrer"
                className={inlineLinkClassName}
              >
                View in store
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ) : null}
          </p>
        ) : (
          <p className="text-muted-foreground">
            It&apos;s saved as a draft, so buyers can&apos;t see it yet. When
            it&apos;s ready, set{" "}
            <button
              type="button"
              onClick={onShowStatus}
              className={inlineLinkClassName}
            >
              Status
            </button>{" "}
            to Active and save.
          </p>
        )}
      </div>
      <TooltipButton
        type="button"
        variant="ghost"
        size="icon-xs"
        label="Dismiss"
        onClick={onDismiss}
      >
        <XIcon aria-hidden="true" />
      </TooltipButton>
    </div>
  );
}

export function ProductForm({
  storeSlug,
  storeName,
  productId,
  currency,
  storeUrlPreview,
  languages,
  initialLanguage,
  initialValues,
  maxImages,
  images,
  storeProductUrl,
  collections,
  hasShippingRates = true,
  canAcceptPayments = true,
  canManagePayments = false,
  isJustCreated = false,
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
  const [options, setOptions] = useState(initialValues.options);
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
  const [seoTitle, setSeoTitle] = useState(initialValues.seoTitle);
  const [seoDescription, setSeoDescription] = useState(
    initialValues.seoDescription,
  );
  const [status, setStatus] = useState(initialValues.status);
  const [isCreatedNoticeShown, setIsCreatedNoticeShown] =
    useState(isJustCreated);

  useEffect(() => {
    if (!isJustCreated) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("created");
    window.history.replaceState(null, "", url);
  }, [isJustCreated]);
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
        router.replace(
          `/dashboard/${storeSlug}/products/${result.createdId}?created=1`,
        );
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
      const savedOptions = options.map((option, index) => {
        const ids = result.options?.[index];
        if (!ids) return option;
        return {
          ...option,
          id: ids.id,
          values: option.values.map((value, valueIndex) => ({
            ...value,
            id: ids.valueIds[valueIndex] ?? value.id,
          })),
        };
      });
      setOptions(savedOptions);
      setVariants((current) => current.map(applySaved));
      setSavedValues({
        name,
        slug: handle.value,
        description,
        seoTitle,
        seoDescription,
        status,
        variants: variants.map(applySaved),
        options: savedOptions,
        translations: fromTranslationStates(translations),
      });
      return result;
    },
    initialState,
  );
  const [dismissedState, setDismissedState] = useState<ProductFormState>();
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [archiveError, setArchiveError] = useState("");
  const [isArchiving, startArchiving] = useTransition();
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
      seoTitle,
      seoDescription,
      status,
      variants,
      options,
      translations: fromTranslationStates(translations),
    }) !== getValuesKey(savedValues);
  const hasOptions = options.some((option) => option.values.length > 0);
  const handleError =
    (isHandleTouched ? getProductSlugError(handle.value) : null) ?? errors.slug;
  const title = isNew ? "New product" : savedValues.name || "Untitled product";
  const prices = variants
    .map((variant) => parsePrice(variant.price, currency))
    .filter((price) => price !== null);
  const lowestPrice = prices.length > 0 ? Math.min(...prices) : null;
  const highestPrice = prices.length > 0 ? Math.max(...prices) : null;
  const totalStock = variants.reduce((sum, variant) => {
    const stock = Number.parseInt(variant.inventory, 10);
    return Number.isFinite(stock) && stock > 0 ? sum + stock : sum;
  }, 0);
  const saveStatus = isPending
    ? "Saving…"
    : isDirty
      ? "Unsaved changes"
      : state.savedAt && state !== dismissedState
        ? "Saved"
        : "";

  useShortcut("mod+s", () => formRef.current?.requestSubmit(), {
    when: () => !isPending && !isArchiving,
    description: isNew ? "Create product" : "Save product",
  });

  useLeaveGuard(isDirty && !isPending);

  useEffect(() => {
    const invalid = Object.keys(state.errors ?? {})[0];
    if (!invalid) return;
    const [field, index, part] = invalid.split(".");
    const id =
      field === "translations" || field === "options"
        ? `${formId}-${invalid}`
        : field === "variants" && index && part
          ? `${formId}-variant-${index}-${part}`
          : `${formId}-${field}`;
    const target = document.getElementById(id);
    const element = target ?? document.getElementById(`${formId}-variants`);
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
    const index = variants.length;
    flushSync(() =>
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
          optionValues: {},
        },
      ]),
    );
    document.getElementById(variantFieldId(index, "name"))?.focus();
  }

  function updateTranslation(
    locale: string,
    changes: (current: TranslationState) => Partial<TranslationState>,
  ) {
    setTranslations((current) => {
      const translation = current[locale] ?? {
        name: "",
        description: "",
        seoTitle: "",
        seoDescription: "",
        handle: { value: "", isEdited: false },
      };
      return {
        ...current,
        [locale]: { ...translation, ...changes(translation) },
      };
    });
  }

  function setArchived(isNextArchived: boolean) {
    const action = isNextArchived ? archiveAction : restoreAction;
    if (!action) return;
    setArchiveError("");
    startArchiving(async () => {
      try {
        await action();
      } catch {
        setArchiveError(
          isNextArchived
            ? "The product couldn't be archived. Try again."
            : "The product couldn't be unarchived. Try again.",
        );
        return;
      }
      const nextStatus = isNextArchived ? "archived" : "draft";
      setStatus(nextStatus);
      setSavedValues((current) => ({ ...current, status: nextStatus }));
      setIsArchiveOpen(false);
    });
  }

  function discardChanges() {
    setName(savedValues.name);
    setHandle({ value: savedValues.slug, isEdited: !isNew });
    setIsHandleTouched(false);
    setTouchedHandles([]);
    setDescription(savedValues.description);
    setSeoTitle(savedValues.seoTitle);
    setSeoDescription(savedValues.seoDescription);
    setStatus(savedValues.status);
    setVariants(savedValues.variants);
    setOptions(savedValues.options);
    setTranslations(toTranslationStates(savedValues.translations));
    setNewImages([]);
    setImageError("");
    setDismissedState(state);
  }

  function makeKey() {
    nextKey.current += 1;
    return `new-${nextKey.current}`;
  }

  function syncVariants(nextOptions: OptionDraft[], current = variants) {
    const synced = syncOptionVariants(nextOptions, current, (optionValues) => ({
      key: makeKey(),
      name: "",
      sku: "",
      price: current.at(-1)?.price ?? "",
      inventory: "0",
      isOrdered: false,
      names: {},
      optionValues,
    }));
    if (!nextOptions.some((option) => option.values.length > 0)) {
      return synced;
    }
    return synced.map((variant) => ({
      ...variant,
      name: getVariantLabel(nextOptions, variant.optionValues),
    }));
  }

  function changeOptions(nextOptions: OptionDraft[]) {
    setOptions(nextOptions);
    setVariants(syncVariants(nextOptions));
  }

  function addOption() {
    const index = options.length;
    flushSync(() => {
      if (index === 0 && variants.length > 1) {
        const first = toFirstOption(variants, makeKey);
        setOptions([first.option]);
        setVariants(syncVariants([first.option], first.variants));
        return;
      }
      changeOptions([
        ...options,
        { key: makeKey(), name: "", names: {}, values: [] },
      ]);
    });
    document.getElementById(fieldId(`options.${index}.name`))?.focus();
  }

  function isOrderedWithout(nextOptions: OptionDraft[]) {
    const kept = new Set(
      syncOptionVariants<OptionVariant>(
        nextOptions,
        variants,
        (optionValues) => ({
          key: "",
          name: "",
          isOrdered: false,
          optionValues,
        }),
      ).map((variant) => variant.key),
    );
    return variants.some(
      (variant) => variant.isOrdered && !kept.has(variant.key),
    );
  }

  const fieldId = (field: string) => `${formId}-${field}`;
  const defaultText = {
    lang: defaultLocale,
    dir: defaultLanguage?.direction,
  };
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
              renameProductHandle(current, event.target.value, defaultLocale),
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
          placeholder="Seven-ply Canadian maple with a medium concave. 8.25 × 31.9 inches, for street and park."
          value={description}
          className="min-h-36 resize-y"
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={describedBy(
            fieldId("description-hint"),
            errors.description && fieldId("description-error"),
          )}
          onChange={(event) => setDescription(event.target.value)}
        />
        <FieldDescription id={fieldId("description-hint")}>
          What it&apos;s made of, its size and how it rides.
        </FieldDescription>
        <FieldError id={fieldId("description-error")}>
          {errors.description}
        </FieldError>
      </Field>

      <SearchListingFields
        id={fieldId}
        name={(field) => field}
        lang={defaultLocale}
        dir={defaultLanguage?.direction}
        storeName={storeName}
        url={`${storeUrlPreview}/${handle.value || "classic-popsicle-deck"}`}
        fallback={{
          name,
          description,
          seoTitle: "",
          seoDescription: "",
          titleLanguage: defaultText,
          descriptionLanguage: defaultText,
        }}
        seoTitle={seoTitle}
        seoDescription={seoDescription}
        errors={{
          seoTitle: errors.seoTitle,
          seoDescription: errors.seoDescription,
        }}
        onSeoTitleChange={setSeoTitle}
        onSeoDescriptionChange={setSeoDescription}
      />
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
    const translatedText = { lang: item.locale, dir: item.direction };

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
                handle: renameProductHandle(current.handle, value, item.locale),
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
                handle: editProductHandle(value, item.locale),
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

        <SearchListingFields
          id={(part) => fieldId(field(part))}
          name={field}
          languageLabel={item.label}
          lang={item.locale}
          dir={item.direction}
          storeName={storeName}
          url={`${storeUrlPreview}/${item.locale}/${translatedSlug || handle.value || "classic-popsicle-deck"}`}
          fallback={
            translation?.name.trim()
              ? {
                  name: translation.name,
                  description: translation.description.trim() || description,
                  seoTitle: "",
                  seoDescription: "",
                  titleLanguage: translatedText,
                  descriptionLanguage: translation.description.trim()
                    ? translatedText
                    : defaultText,
                }
              : {
                  name,
                  description,
                  seoTitle,
                  seoDescription,
                  titleLanguage: defaultText,
                  descriptionLanguage: defaultText,
                }
          }
          seoTitle={translation?.seoTitle ?? ""}
          seoDescription={translation?.seoDescription ?? ""}
          errors={{
            seoTitle: errors[field("seoTitle")],
            seoDescription: errors[field("seoDescription")],
          }}
          onSeoTitleChange={(value) =>
            updateTranslation(item.locale, () => ({ seoTitle: value }))
          }
          onSeoDescriptionChange={(value) =>
            updateTranslation(item.locale, () => ({ seoDescription: value }))
          }
        />

        {hasOptions ? (
          <FieldSet>
            <FieldLegend variant="label">Options in {item.label}</FieldLegend>
            <FieldDescription>
              Empty ones show the {defaultLanguage?.label} text. Variant names
              follow the values.
            </FieldDescription>
            <div className="flex flex-col gap-5">
              {options.map((option, index) => {
                const optionLabel = option.name || `Option ${index + 1}`;
                const nameKey = `${field("optionName")}.${index}`;
                return (
                  <div
                    key={option.key}
                    role="group"
                    aria-label={`${optionLabel} in ${item.label}`}
                    className="grid gap-3 sm:grid-cols-2"
                  >
                    <Field
                      className="sm:col-span-2"
                      data-invalid={errors[nameKey] ? true : undefined}
                    >
                      <FieldLabel htmlFor={fieldId(nameKey)}>
                        {optionLabel}
                        <span className="sr-only"> name in {item.label}</span>
                      </FieldLabel>
                      <Input
                        id={fieldId(nameKey)}
                        name={field("optionName")}
                        maxLength={maxOptionTextLength}
                        autoComplete="off"
                        lang={item.locale}
                        dir={item.direction}
                        placeholder={showsDefaultText ? option.name : undefined}
                        value={option.names[item.locale] ?? ""}
                        aria-invalid={errors[nameKey] ? true : undefined}
                        onChange={(event) =>
                          setOptions((current) =>
                            current.map((entry) =>
                              entry.key === option.key
                                ? {
                                    ...entry,
                                    names: {
                                      ...entry.names,
                                      [item.locale]: event.target.value,
                                    },
                                  }
                                : entry,
                            ),
                          )
                        }
                      />
                      <FieldError>{errors[nameKey]}</FieldError>
                    </Field>
                    {option.values.map((value, valueIndex) => {
                      const valueKey = `${field("optionValue")}.${index}.${valueIndex}`;
                      return (
                        <Field
                          key={value.key}
                          data-invalid={errors[valueKey] ? true : undefined}
                        >
                          <FieldLabel
                            htmlFor={fieldId(valueKey)}
                            className="font-normal text-muted-foreground"
                          >
                            {value.value || `Value ${valueIndex + 1}`}
                            <span className="sr-only"> in {item.label}</span>
                          </FieldLabel>
                          <Input
                            id={fieldId(valueKey)}
                            name={`${field("optionValue")}.${index}`}
                            maxLength={maxOptionTextLength}
                            autoComplete="off"
                            lang={item.locale}
                            dir={item.direction}
                            placeholder={
                              showsDefaultText ? value.value : undefined
                            }
                            value={value.names[item.locale] ?? ""}
                            aria-invalid={errors[valueKey] ? true : undefined}
                            onChange={(event) =>
                              setOptions((current) =>
                                current.map((entry) =>
                                  entry.key === option.key
                                    ? {
                                        ...entry,
                                        values: entry.values.map((other) =>
                                          other.key === value.key
                                            ? {
                                                ...other,
                                                names: {
                                                  ...other.names,
                                                  [item.locale]:
                                                    event.target.value,
                                                },
                                              }
                                            : other,
                                        ),
                                      }
                                    : entry,
                                ),
                              )
                            }
                          />
                          <FieldError>{errors[valueKey]}</FieldError>
                        </Field>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </FieldSet>
        ) : (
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
                      {variant.name ? (
                        <VariantName name={variant.name} />
                      ) : (
                        `Variant ${index + 1}`
                      )}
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
        )}
      </FieldGroup>
    );
  }

  const sectionHeading =
    "flex h-7.5 items-center justify-between gap-3 border-b border-border";
  const sectionTitle = "text-[0.8125rem] font-medium text-foreground";
  const cellInput =
    "h-7.5 rounded-md border-transparent bg-transparent px-2 text-[0.8125rem] shadow-none hover:border-input md:text-[0.8125rem] dark:bg-transparent";
  const canArchive = Boolean(archiveAction) && !isArchived;
  const canUnarchive = Boolean(restoreAction) && isArchived;

  return (
    <>
      <form
        noValidate={languages.length > 1}
        ref={formRef}
        action={formAction}
        onSubmit={(event) => {
          if (isSavingRef.current || isArchiving) {
            event.preventDefault();
            return;
          }
          isSavingRef.current = true;
        }}
        aria-labelledby={fieldId("title")}
        className="flex flex-col [html:has(&)]:scroll-pt-36 md:[html:has(&)]:scroll-pt-20"
      >
        <input type="hidden" name="defaultLocale" value={defaultLocale} />
        <div className="sticky top-14 z-10 -mx-4 -mt-5 border-b border-border bg-background/90 px-4 backdrop-blur-md sm:-mx-6 sm:px-6 md:top-0 md:-mx-10 md:-mt-7 md:px-10">
          <div className="mx-auto flex h-12 max-w-5xl items-center gap-2">
            <nav
              aria-label="Breadcrumb"
              className="flex min-w-0 flex-1 items-center gap-1.5 text-[0.8125rem] leading-4"
            >
              <Link
                href={`/dashboard/${storeSlug}/products`}
                className="shrink-0 rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                Products
              </Link>
              <span aria-hidden="true" className="text-muted-foreground">
                /
              </span>
              <h1
                id={fieldId("title")}
                className="truncate font-medium text-foreground"
              >
                {title}
              </h1>
            </nav>
            <p
              role="status"
              className="sr-only text-[0.8125rem] text-muted-foreground sm:not-sr-only sm:flex sm:items-center sm:gap-1.5 sm:whitespace-nowrap"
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
              size="sm"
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
              size="sm"
              disabled={isPending || isArchiving}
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
            {!isNew && (canArchive || canUnarchive || storeProductUrl) ? (
              <Menu>
                <Tooltip type="label">
                  <TooltipTrigger
                    render={
                      <MenuTrigger
                        render={
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                          />
                        }
                      />
                    }
                  >
                    <EllipsisIcon aria-hidden="true" />
                  </TooltipTrigger>
                  <TooltipContent side="bottom">More actions</TooltipContent>
                </Tooltip>
                <MenuContent align="end" className="min-w-48">
                  {storeProductUrl && savedValues.status === "active" ? (
                    <MenuItem
                      label="View in store"
                      render={
                        <a
                          href={storeProductUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        />
                      }
                    >
                      <ArrowUpRightIcon
                        aria-hidden="true"
                        className="text-muted-foreground"
                      />
                      View in store
                    </MenuItem>
                  ) : null}
                  {storeProductUrl &&
                  savedValues.status === "active" &&
                  (canArchive || canUnarchive) ? (
                    <MenuSeparator />
                  ) : null}
                  {canArchive ? (
                    <MenuItem
                      disabled={isPending || isArchiving}
                      onSelect={() => setIsArchiveOpen(true)}
                    >
                      <ArchiveIcon
                        aria-hidden="true"
                        className="text-muted-foreground"
                      />
                      Archive product…
                    </MenuItem>
                  ) : null}
                  {canUnarchive ? (
                    <MenuItem
                      disabled={isPending || isArchiving}
                      onSelect={() => setArchived(false)}
                    >
                      <ArchiveRestoreIcon
                        aria-hidden="true"
                        className="text-muted-foreground"
                      />
                      Unarchive as draft
                    </MenuItem>
                  ) : null}
                </MenuContent>
              </Menu>
            ) : null}
          </div>
        </div>

        <div className="mx-auto grid w-full max-w-5xl gap-8 pt-6 md:pt-8 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-0">
          <div className="flex min-w-0 flex-col gap-8 lg:pe-10">
            {isCreatedNoticeShown && !state.savedAt ? (
              <CreatedNotice
                isActive={savedValues.status === "active"}
                hasStock={savedValues.variants.some(
                  (variant) => Number.parseInt(variant.inventory, 10) > 0,
                )}
                canAcceptPayments={canAcceptPayments}
                canManagePayments={canManagePayments}
                storeSlug={storeSlug}
                storeProductUrl={storeProductUrl}
                onShowStatus={() => {
                  const trigger = document.getElementById(fieldId("status"));
                  trigger?.scrollIntoView({ block: "center" });
                  trigger?.focus({ preventScroll: true });
                }}
                onDismiss={() => {
                  flushSync(() => {
                    setIsCreatedNoticeShown(false);
                    if (language !== defaultLocale) showLanguage(defaultLocale);
                  });
                  document.getElementById(fieldId("name"))?.focus();
                }}
              />
            ) : null}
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
              <section
                aria-labelledby={fieldId("media-heading")}
                className="flex flex-col gap-3"
              >
                <div className={sectionHeading}>
                  <h2 id={fieldId("media-heading")} className={sectionTitle}>
                    Media
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Uploads when you create the product
                  </p>
                </div>
                <FileInput
                  multiple
                  className="flex flex-col gap-2"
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
                    className="grid grid-cols-3 gap-2 empty:hidden sm:grid-cols-5"
                  >
                    <FileInputItem className="relative aspect-square overflow-hidden rounded-lg bg-muted ring-1 ring-border outline-none ring-inset focus-visible:ring-3 focus-visible:ring-ring">
                      {({ file }) => (
                        <>
                          <PendingImagePreview file={file} />
                          <FileInputItemRemove className="absolute inset-e-1.5 top-1.5 flex size-7 items-center justify-center rounded-md bg-background/90 text-foreground transition-colors hover:bg-background focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                            <XIcon aria-hidden="true" className="size-4" />
                          </FileInputItemRemove>
                        </>
                      )}
                    </FileInputItem>
                  </FileInputList>
                  <FileInputDropzone className="flex-row flex-wrap gap-x-3 gap-y-1 rounded-lg px-4 py-3 text-[0.8125rem]">
                    <ImageUpIcon
                      aria-hidden="true"
                      className="size-4 text-muted-foreground"
                    />
                    <span>Drop images here or</span>
                    <FileInputTrigger className="h-8 gap-1 px-3 text-[0.8rem]">
                      Choose images
                    </FileInputTrigger>
                    <span className="text-xs text-muted-foreground">
                      JPEG, PNG, WebP or AVIF, up to 4 MB each.{" "}
                      {maxImages - newImages.length} of {maxImages} left.
                    </span>
                  </FileInputDropzone>
                </FileInput>
                {imageError && (
                  <p role="alert" className="text-sm text-destructive">
                    {imageError}
                  </p>
                )}
              </section>
            )}

            <section
              aria-labelledby={fieldId("variants-heading")}
              className="flex min-w-0 flex-col"
            >
              <div className={sectionHeading}>
                <h2 id={fieldId("variants-heading")} className={sectionTitle}>
                  Variants
                </h2>
                <p className="text-xs text-muted-foreground">
                  Prices in {currency.toUpperCase()}
                </p>
              </div>
              <div className="flex flex-col gap-1 pt-2 text-xs leading-4 text-muted-foreground">
                <p>
                  Variants are the versions you sell, such as sizes, each with
                  its own price and stock. A SKU is an optional stock code for
                  your own records.
                </p>
                {hasShippingRates ? null : (
                  <p>
                    Shipping is free for buyers until you add a rate in{" "}
                    <Link
                      href={`/dashboard/${storeSlug}/shipping`}
                      className={inlineLinkClassName}
                    >
                      Shipping
                    </Link>
                    .
                  </p>
                )}
              </div>
              <ProductOptions
                options={options}
                errors={errors}
                fieldId={fieldId}
                lang={defaultLocale}
                dir={defaultLanguage?.direction}
                onChange={changeOptions}
                onAddOption={addOption}
                isOrderedWithout={isOrderedWithout}
                makeKey={makeKey}
              />
              {errors.variants && (
                <p
                  id={fieldId("variants")}
                  tabIndex={-1}
                  role="alert"
                  className="pt-2 text-[0.8125rem] text-destructive"
                >
                  {errors.variants}
                </p>
              )}
              <div
                aria-hidden="true"
                className="grid h-7.5 grid-cols-[minmax(0,1fr)_7.5rem_6.5rem_5rem_2rem] items-center gap-2 border-b border-border px-0.5 text-xs text-muted-foreground max-sm:hidden"
              >
                <span className="px-2">Variant</span>
                <span className="px-2">SKU</span>
                <span className="px-2 text-end">Price</span>
                <span className="px-2 text-end">Stock</span>
              </div>
              <div className="flex flex-col">
                {variants.map((variant, index) => {
                  const error = (part: string) =>
                    errors[`variants.${index}.${part}`];
                  const variantName = variant.name || `variant ${index + 1}`;
                  const rowErrors = (
                    ["name", "sku", "price", "inventory"] as const
                  )
                    .map((part) => ({ part, message: error(part) }))
                    .filter((item) => item.message);
                  return (
                    <div
                      key={variant.key}
                      role="group"
                      aria-label={`Variant ${index + 1}${variant.name ? `, ${variant.name}` : ""}`}
                      className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_2rem] items-center gap-x-2 gap-y-1 border-b border-border px-0.5 py-1.5 sm:grid-cols-[minmax(0,1fr)_7.5rem_6.5rem_5rem_2rem] sm:py-1"
                    >
                      <input
                        type="hidden"
                        name="variantKey"
                        value={variant.key}
                      />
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
                            label: `Variant ${index + 1} name`,
                            short: "Variant",
                            input: "variantName",
                            placeholder: "8.25″",
                          },
                          {
                            part: "sku",
                            label: `SKU for ${variantName}`,
                            short: "SKU",
                            input: "variantSku",
                            placeholder: "SKU-001",
                          },
                          {
                            part: "price",
                            label: `Price for ${variantName}`,
                            short: "Price",
                            input: "variantPrice",
                            placeholder: formatPriceInput(6000, currency),
                          },
                          {
                            part: "inventory",
                            label: `Stock for ${variantName}`,
                            short: "Stock",
                            input: "variantInventory",
                            placeholder: "0",
                          },
                        ] as const
                      ).map(({ part, label, short, input, placeholder }) =>
                        part === "name" && hasOptions ? (
                          <div
                            key={part}
                            className="flex min-w-0 flex-col gap-0.5 max-sm:col-span-3"
                          >
                            <span
                              aria-hidden="true"
                              className="px-2 text-xs text-muted-foreground sm:hidden"
                            >
                              {short}
                            </span>
                            <input
                              type="hidden"
                              name="variantValues"
                              value={options
                                .map((option) =>
                                  option.values.findIndex(
                                    (value) =>
                                      value.key ===
                                      variant.optionValues[option.key],
                                  ),
                                )
                                .join(",")}
                            />
                            <span className="flex h-7.5 min-w-0 items-center px-2 text-[0.8125rem]">
                              <span className="truncate">
                                <VariantName name={variant.name} />
                              </span>
                            </span>
                          </div>
                        ) : (
                          <label
                            key={part}
                            className={cn(
                              "flex min-w-0 flex-col gap-0.5",
                              part === "name" && "max-sm:col-span-3",
                              part === "sku" && "max-sm:order-1",
                              part === "price" && "max-sm:order-2",
                              part === "inventory" && "max-sm:order-3",
                            )}
                          >
                            <span
                              aria-hidden="true"
                              className={cn(
                                "px-2 text-xs text-muted-foreground sm:hidden",
                                (part === "price" || part === "inventory") &&
                                  "text-end",
                              )}
                            >
                              {short}
                            </span>
                            <span className="sr-only">{label}</span>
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
                                  : part === "sku"
                                    ? "ltr"
                                    : undefined
                              }
                              value={variant[part]}
                              className={cn(
                                cellInput,
                                part === "sku" &&
                                  "font-mono text-xs md:text-xs",
                                (part === "price" || part === "inventory") &&
                                  "text-end tabular-nums",
                              )}
                              aria-invalid={error(part) ? true : undefined}
                              aria-describedby={describedBy(
                                error(part) &&
                                  `${variantFieldId(index, part)}-error`,
                              )}
                              onChange={(event) =>
                                updateVariant(variant.key, {
                                  [part]: event.target.value,
                                })
                              }
                            />
                          </label>
                        ),
                      )}
                      <div className="flex justify-end max-sm:col-start-4 max-sm:row-start-1 max-sm:self-end sm:self-center">
                        {variant.isOrdered ? (
                          <TooltipButton
                            label={`${variant.name || `Variant ${index + 1}`} has been ordered, so it can't be removed`}
                            aria-disabled="true"
                            className="text-muted-foreground"
                          >
                            <LockIcon aria-hidden="true" className="size-3.5" />
                          </TooltipButton>
                        ) : hasOptions ? null : variants.length === 1 ? (
                          <TooltipButton
                            label="A product needs at least one variant"
                            aria-disabled="true"
                            className="text-muted-foreground/60"
                          >
                            <Trash2Icon
                              aria-hidden="true"
                              className="size-3.5"
                            />
                          </TooltipButton>
                        ) : (
                          <TooltipButton
                            label={`Remove ${variantName}`}
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => {
                              setVariants((current) =>
                                current.filter(
                                  (item) => item.key !== variant.key,
                                ),
                              );
                              document
                                .getElementById(fieldId("add-variant"))
                                ?.focus();
                            }}
                          >
                            <Trash2Icon
                              aria-hidden="true"
                              className="size-3.5"
                            />
                          </TooltipButton>
                        )}
                      </div>
                      {rowErrors.length > 0 ? (
                        <div className="col-span-full flex flex-col gap-0.5 px-2 pb-1 max-sm:order-4">
                          {rowErrors.map(({ part, message }) => (
                            <FieldError
                              key={part}
                              id={`${variantFieldId(index, part)}-error`}
                            >
                              {message}
                            </FieldError>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              {hasOptions ? null : (
                <div className="pt-1.5">
                  <Button
                    id={fieldId("add-variant")}
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-foreground"
                    onClick={addVariant}
                  >
                    <PlusIcon aria-hidden="true" />
                    Add variant
                  </Button>
                </div>
              )}
            </section>
          </div>

          <aside
            aria-label="Product details"
            className="border-t border-border pt-6 lg:border-s lg:border-t-0 lg:ps-6 lg:pt-0"
          >
            <div className="flex flex-col gap-6 lg:sticky lg:top-20 lg:-me-1 lg:-mb-1 lg:max-h-[calc(100svh-6.75rem)] lg:overflow-y-auto lg:pe-1 lg:pb-1">
              <dl className="flex flex-col gap-5 text-[0.8125rem] leading-4.5">
                <div className="flex flex-col gap-1.5">
                  <dt
                    id={fieldId("status-label")}
                    className="text-xs leading-4 text-muted-foreground"
                  >
                    Status
                  </dt>
                  <dd>
                    {isArchived ? (
                      <div className="flex flex-col items-start gap-2">
                        <input type="hidden" name="status" value="archived" />
                        <span className="inline-flex h-5.5 w-max items-center gap-1.5 rounded-full px-2 text-xs leading-4 font-medium whitespace-nowrap text-soft-foreground ring-1 ring-border ring-inset">
                          <StatusDot status="archived" />
                          Archived
                        </span>
                        <p className="text-muted-foreground">
                          The store doesn't show it.
                        </p>
                        {restoreAction ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isPending || isArchiving}
                            onClick={() => setArchived(false)}
                          >
                            <ArchiveRestoreIcon aria-hidden="true" />
                            {isArchiving
                              ? "Unarchiving…"
                              : "Unarchive as draft"}
                          </Button>
                        ) : null}
                        {archiveError && !isArchiveOpen ? (
                          <p role="alert" className="text-destructive">
                            {archiveError}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <>
                        <Select
                          name="status"
                          items={[...statusOptions]}
                          value={status}
                          onValueChange={(value) => {
                            if (value === "draft" || value === "active") {
                              setStatus(value);
                            }
                          }}
                        >
                          <SelectTrigger
                            id={fieldId("status")}
                            size="sm"
                            className="w-full"
                            aria-labelledby={fieldId("status-label")}
                            aria-describedby={describedBy(
                              fieldId("status-description"),
                              errors.status && fieldId("status-error"),
                            )}
                            aria-invalid={errors.status ? true : undefined}
                          >
                            <SelectValue>
                              <StatusDot status={status} />
                              {statusLabels[status]}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {statusOptions.map((option) => (
                                <SelectItem
                                  key={option.value}
                                  value={option.value}
                                  label={option.label}
                                  className={cn(
                                    "before:size-1.5 before:shrink-0 before:rounded-full",
                                    option.value === "active"
                                      ? "before:bg-success"
                                      : "before:bg-muted-foreground",
                                  )}
                                >
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                        <p
                          id={fieldId("status-description")}
                          className="pt-1.5 text-xs leading-4 text-muted-foreground"
                        >
                          {status === "active"
                            ? "Shows in the store."
                            : "Hidden from buyers until you set it to Active."}
                        </p>
                        <FieldError id={fieldId("status-error")}>
                          {errors.status}
                        </FieldError>
                      </>
                    )}
                  </dd>
                </div>
                <div className="flex flex-col gap-1.5">
                  <dt className="text-xs leading-4 text-muted-foreground">
                    Price
                  </dt>
                  <dd className="text-foreground tabular-nums">
                    {lowestPrice === null || highestPrice === null
                      ? "—"
                      : lowestPrice === highestPrice
                        ? formatAmount(lowestPrice, currency)
                        : `${formatAmount(lowestPrice, currency)} – ${formatAmount(highestPrice, currency)}`}
                  </dd>
                </div>
                <div className="flex flex-col gap-1.5">
                  <dt className="text-xs leading-4 text-muted-foreground">
                    Inventory
                  </dt>
                  <dd className="text-foreground">
                    <span className="tabular-nums">{totalStock}</span> in stock
                    <span className="text-muted-foreground">
                      {" "}
                      ·{" "}
                      {variants.length === 1
                        ? "1 variant"
                        : `${variants.length} variants`}
                    </span>
                  </dd>
                </div>
                <div className="flex flex-col gap-1.5">
                  <dt className="text-xs leading-4 text-muted-foreground">
                    <label htmlFor={fieldId("slug")}>URL handle</label>
                  </dt>
                  <dd className="flex flex-col gap-1.5">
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
                      className="h-8 font-mono text-xs md:text-xs"
                      aria-invalid={handleError ? true : undefined}
                      aria-describedby={describedBy(
                        fieldId("slug-hint"),
                        fieldId("slug-preview"),
                        handleError && fieldId("slug-error"),
                      )}
                      onChange={(event) =>
                        setHandle(
                          editProductHandle(event.target.value, defaultLocale),
                        )
                      }
                      onBlur={() => setIsHandleTouched(true)}
                    />
                    <p
                      id={fieldId("slug-preview")}
                      dir="ltr"
                      translate="no"
                      className="font-mono text-xs leading-4 wrap-break-word text-muted-foreground"
                    >
                      <span className="sr-only">Store link: </span>
                      {storeUrlPreview}/<wbr />
                      <span className="text-foreground">
                        {handle.value || "classic-popsicle-deck"}
                      </span>
                    </p>
                    <p
                      id={fieldId("slug-hint")}
                      className="text-xs leading-4 text-muted-foreground"
                    >
                      The last part of this product&apos;s web address.
                    </p>
                    <FieldError id={fieldId("slug-error")}>
                      {handleError}
                    </FieldError>
                  </dd>
                </div>
              </dl>
              {collections}
            </div>
          </aside>
        </div>
      </form>

      <AlertDialog
        open={isArchiveOpen}
        onOpenChange={(isOpen) => {
          if (!isArchiving) setIsArchiveOpen(isOpen);
        }}
      >
        <AlertDialogBackdrop />
        <AlertDialogContent>
          <div className="flex flex-col gap-1.5">
            <AlertDialogTitle>Archive {title}?</AlertDialogTitle>
            <AlertDialogDescription>
              The store stops showing it. Past orders keep their details, and
              you can unarchive it later.
              {isDirty ? " Your unsaved changes stay in the editor." : null}
            </AlertDialogDescription>
          </div>
          {archiveError ? (
            <p role="alert" className="text-sm text-destructive">
              {archiveError}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <AlertDialogClose
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending || isArchiving}
                />
              }
            >
              Cancel
            </AlertDialogClose>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isPending || isArchiving}
              onClick={() => setArchived(true)}
            >
              {isArchiving ? "Archiving…" : "Archive product"}
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
