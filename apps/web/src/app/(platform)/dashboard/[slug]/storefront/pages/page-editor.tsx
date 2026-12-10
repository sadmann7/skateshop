"use client";

import type { StorePageKind } from "@skateshop/db/schema";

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
import { Checkbox } from "@skateshop/ui/components/checkbox";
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
import {
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@skateshop/ui/components/tabs";
import { useShortcut } from "@skateshop/ui/hooks/use-shortcut";
import { cn } from "@skateshop/ui/lib/utils";
import { ArrowUpRightIcon, ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";

import type { StoreLanguage } from "@/lib/locales";

import { RichTextEditor } from "@/components/rich-text-editor";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import {
  getPageSlugError,
  maxPageTitle,
  pageTranslationField,
  storePageKindLabels,
  storePageKinds,
} from "@/lib/page-form";
import {
  editProductHandle,
  type ProductHandle,
  renameProductHandle,
} from "@/lib/product-handle";

import {
  type PageFormState,
  savePageAction,
  togglePageVisibilityAction,
} from "./actions";

export interface PageFormText {
  title: string;
  slug: string;
  body: string;
}

export interface PageFormValues extends PageFormText {
  kind: StorePageKind | null;
  isVisible: boolean;
  linkInFooterHelp: boolean;
  translations: Partial<Record<string, PageFormText>>;
}

interface TranslationState {
  title: string;
  handle: ProductHandle;
  body: string;
}

interface PageEditorProps {
  storeSlug: string;
  imageOrigin: string | null;
  pageId: string | null;
  storeUrl: string;
  storeUrlPreview: string;
  languages: StoreLanguage[];
  initialValues: PageFormValues;
  deleteAction?: () => Promise<void>;
}

const initialState: PageFormState = {};

const kindItems = [
  { value: "none", label: "None" },
  ...storePageKinds.map((kind) => ({
    value: kind,
    label: storePageKindLabels[kind],
  })),
];

function parseKind(value: string): StorePageKind | null {
  return storePageKinds.find((kind) => kind === value) ?? null;
}

function toTranslationStates(
  translations: PageFormValues["translations"],
): Partial<Record<string, TranslationState>> {
  return Object.fromEntries(
    Object.entries(translations).map(([locale, translation]) => [
      locale,
      translation && {
        title: translation.title,
        body: translation.body,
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
): PageFormValues["translations"] {
  return Object.fromEntries(
    Object.entries(translations).map(([locale, translation]) => [
      locale,
      translation && {
        title: translation.title,
        slug: translation.handle.value,
        body: translation.body,
      },
    ]),
  );
}

function getValuesKey(values: PageFormValues) {
  return JSON.stringify([
    values.title,
    values.slug,
    values.body,
    values.kind,
    values.isVisible,
    values.linkInFooterHelp,
    Object.entries(values.translations)
      .filter(
        ([, translation]) =>
          translation?.title || translation?.slug || translation?.body,
      )
      .map(([locale, translation]) => [
        locale,
        translation?.title,
        translation?.slug,
        translation?.body,
      ]),
  ]);
}

function getErrorLocale(key: string, defaultLocale: string) {
  const [field, locale] = key.split(".");
  if (field === "translations") return locale;
  if (field === "title" || field === "slug" || field === "body") {
    return defaultLocale;
  }
  return undefined;
}

function buildPageUrl(
  storeUrl: string,
  slug: string,
  locale: string,
  defaultLocale: string,
) {
  const base = storeUrl.replace(/\/$/, "");
  const localePrefix = locale === defaultLocale ? "" : `/${locale}`;
  return `${base}${localePrefix}/pages/${encodeURIComponent(slug)}`;
}

export function PageEditor({
  storeSlug,
  imageOrigin,
  pageId,
  storeUrl,
  storeUrlPreview,
  languages,
  initialValues,
  deleteAction,
}: PageEditorProps) {
  const defaultLanguage = languages[0];
  const defaultLocale = defaultLanguage?.locale ?? "en";
  const [language, setLanguage] = useState<string>(defaultLocale);
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const isSavingRef = useRef(false);
  const formId = useId();
  const [savedValues, setSavedValues] = useState(initialValues);
  const [title, setTitle] = useState(initialValues.title);
  const [handle, setHandle] = useState<ProductHandle>({
    value: initialValues.slug,
    isEdited: pageId !== null,
  });
  const [isHandleTouched, setIsHandleTouched] = useState(false);
  const [touchedHandles, setTouchedHandles] = useState<string[]>([]);
  const [body, setBody] = useState(initialValues.body);
  const [kind, setKind] = useState(initialValues.kind);
  const [isVisible, setIsVisible] = useState(initialValues.isVisible);
  const [linkInFooterHelp, setLinkInFooterHelp] = useState(
    initialValues.linkInFooterHelp,
  );
  const [translations, setTranslations] = useState(() =>
    toTranslationStates(initialValues.translations),
  );
  const [isToggling, startToggling] = useTransition();
  const [isDeleting, startDeleting] = useTransition();

  const [state, formAction, isPending] = useActionState(
    async (previous: PageFormState, formData: FormData) => {
      const result = await savePageAction(
        storeSlug,
        pageId,
        previous,
        formData,
      ).finally(() => {
        isSavingRef.current = false;
      });
      const firstError = Object.keys(result.errors ?? {})[0];
      const errorLocale =
        firstError && getErrorLocale(firstError, defaultLocale);
      if (errorLocale) setLanguage(errorLocale);
      if (result.createdId) {
        router.replace(
          `/dashboard/${storeSlug}/storefront/pages/${result.createdId}`,
        );
        return result;
      }
      if (result.savedAt) {
        setSavedValues({
          title,
          slug: handle.value,
          body,
          kind,
          isVisible,
          linkInFooterHelp,
          translations: fromTranslationStates(translations),
        });
        router.refresh();
      }
      return result;
    },
    initialState,
  );

  const errors = state.errors ?? {};
  const isNew = pageId === null;
  const currentValues: PageFormValues = {
    title,
    slug: handle.value,
    body,
    kind,
    isVisible,
    linkInFooterHelp,
    translations: fromTranslationStates(translations),
  };
  const isDirty = getValuesKey(currentValues) !== getValuesKey(savedValues);
  const handleError =
    (isHandleTouched ? getPageSlugError(handle.value) : null) ?? errors.slug;
  const headingTitle = isNew
    ? title.trim() || "New page"
    : savedValues.title || "Untitled page";
  const saveStatus = isPending
    ? "Saving…"
    : isDirty
      ? "Unsaved changes"
      : state.savedAt
        ? "Saved"
        : "";

  const activeLocaleSlug =
    language === defaultLocale
      ? savedValues.slug
      : savedValues.translations[language]?.slug || savedValues.slug;
  const viewPageHref =
    !isNew && savedValues.slug && isVisible
      ? buildPageUrl(storeUrl, activeLocaleSlug, language, defaultLocale)
      : null;

  useShortcut("mod+s", () => formRef.current?.requestSubmit(), {
    when: () => !isPending,
    description: isNew ? "Create page" : "Save page",
  });

  useLeaveGuard(isDirty);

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
        title: "",
        body: "",
        handle: { value: "", isEdited: false },
      };
      return {
        ...current,
        [locale]: { ...translation, ...changes(translation) },
      };
    });
  }

  function onToggleVisibility() {
    if (!pageId || isToggling) return;
    const next = !isVisible;
    startToggling(async () => {
      const ok = await togglePageVisibilityAction(storeSlug, pageId, next);
      if (ok) {
        setIsVisible(next);
        setSavedValues((current) => ({ ...current, isVisible: next }));
        router.refresh();
      }
    });
  }

  const fieldId = (field: string) => `${formId}-${field}`;
  const formElementId = fieldId("form");
  const pagesListHref = `/dashboard/${storeSlug}/storefront/pages`;

  const defaultFields = (
    <div className="flex flex-col gap-4.5">
      <Field data-invalid={errors.title ? true : undefined}>
        <FieldLabel
          htmlFor={fieldId("title")}
          className="text-[13px]/5 font-medium"
        >
          Title
        </FieldLabel>
        <Input
          id={fieldId("title")}
          name="title"
          required={language === defaultLocale}
          lang={defaultLocale}
          dir={defaultLanguage?.direction}
          maxLength={maxPageTitle}
          autoComplete="off"
          placeholder="Shipping"
          value={title}
          aria-invalid={errors.title ? true : undefined}
          onChange={(event) => {
            setTitle(event.target.value);
            setHandle((current) =>
              renameProductHandle(current, event.target.value),
            );
          }}
          className="h-8 rounded-md px-2.5 text-[13px]"
        />
        <FieldError>{errors.title}</FieldError>
      </Field>

      <Field data-invalid={handleError ? true : undefined}>
        <FieldLabel
          htmlFor={fieldId("slug")}
          className="text-[13px]/5 font-medium"
        >
          URL
        </FieldLabel>
        <div
          dir="ltr"
          className={cn(
            "flex h-8 items-center rounded-md bg-card px-2.5 shadow-[inset_0_0_0_1px_var(--input)] focus-within:ring-3 focus-within:ring-ring/50",
            handleError && "shadow-[inset_0_0_0_1px_var(--destructive)]",
          )}
        >
          <span className="hidden shrink-0 font-mono text-[13px] text-muted-foreground sm:inline">
            {storeUrlPreview}/pages/
          </span>
          <span className="shrink-0 font-mono text-[13px] text-muted-foreground sm:hidden">
            /pages/
          </span>
          <input
            id={fieldId("slug")}
            name="slug"
            required
            maxLength={100}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            placeholder="shipping"
            value={handle.value}
            aria-invalid={handleError ? true : undefined}
            onChange={(event) =>
              setHandle(editProductHandle(event.target.value))
            }
            onBlur={() => setIsHandleTouched(true)}
            className="h-full min-w-0 flex-1 bg-transparent font-mono text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>
        <p className="text-xs/4 text-muted-foreground">
          <span className="hidden sm:inline">
            Pages always live under /pages/, so they can&apos;t clash with
            product links.
          </span>
          <span className="sm:hidden">Pages always live under /pages/.</span>
        </p>
        <FieldError>{handleError}</FieldError>
      </Field>

      <Field data-invalid={errors.body ? true : undefined}>
        <FieldLabel
          id={fieldId("body-label")}
          htmlFor={fieldId("body")}
          className="text-[13px]/5 font-medium"
        >
          Content
        </FieldLabel>
        <RichTextEditor
          storeSlug={storeSlug}
          imageOrigin={imageOrigin}
          id={fieldId("body")}
          name="body"
          labelId={fieldId("body-label")}
          value={body}
          lang={defaultLocale}
          dir={defaultLanguage?.direction}
          placeholder="Orders ship from Columbus, Ohio within two business days."
          ariaInvalid={Boolean(errors.body)}
          onChange={setBody}
        />
        <FieldError>{errors.body}</FieldError>
      </Field>
    </div>
  );

  function renderTranslationFields(item: StoreLanguage) {
    const translation = translations[item.locale];
    const field = (part: Parameters<typeof pageTranslationField>[1]) =>
      pageTranslationField(item.locale, part);
    const titleError = errors[field("title")];
    const bodyError = errors[field("body")];
    const slugError =
      (touchedHandles.includes(item.locale) &&
      translation?.title &&
      translation.handle.value
        ? getPageSlugError(translation.handle.value)
        : null) ?? errors[field("slug")];
    const translatedSlug = translation?.handle.value ?? "";
    const showsDefaultText = item.direction === defaultLanguage?.direction;

    return (
      <div className="flex flex-col gap-4.5">
        {!savedValues.translations[item.locale]?.title &&
        !translation?.title ? (
          <div className="flex items-start gap-2.5 rounded-lg bg-warning/14 px-3 py-2.5 text-[13px]/4.5 text-foreground">
            <span
              aria-hidden="true"
              className="mt-1.5 size-1.5 shrink-0 rounded-full bg-warning"
            />
            <p>
              Not translated yet, so {item.label} shoppers see the{" "}
              {defaultLanguage?.label} page. Add a title to start.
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
            placeholder={showsDefaultText ? title : undefined}
            value={translation?.title ?? ""}
            aria-invalid={titleError ? true : undefined}
            onChange={(event) => {
              const value = event.target.value;
              updateTranslation(item.locale, (current) => ({
                title: value,
                handle: renameProductHandle(current.handle, value),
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
              {storeUrlPreview}/{item.locale}/pages/
            </span>
            <span className="shrink-0 font-mono text-[13px] text-muted-foreground sm:hidden">
              /{item.locale}/pages/
            </span>
            <input
              id={fieldId(field("slug"))}
              name={field("slug")}
              maxLength={100}
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              placeholder={handle.value || "shipping"}
              value={translatedSlug}
              aria-invalid={slugError ? true : undefined}
              onChange={(event) =>
                updateTranslation(item.locale, () => ({
                  handle: editProductHandle(event.target.value),
                }))
              }
              onBlur={() =>
                setTouchedHandles((current) => [...current, item.locale])
              }
              className="h-full min-w-0 flex-1 bg-transparent font-mono text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>
          <FieldError>{slugError}</FieldError>
        </Field>

        <Field data-invalid={bodyError ? true : undefined}>
          <FieldLabel
            id={fieldId(`${field("body")}-label`)}
            htmlFor={fieldId(field("body"))}
            className="text-[13px]/5 font-medium"
          >
            Content in {item.label}
          </FieldLabel>
          <RichTextEditor
            storeSlug={storeSlug}
            imageOrigin={imageOrigin}
            id={fieldId(field("body"))}
            name={field("body")}
            labelId={fieldId(`${field("body")}-label`)}
            value={translation?.body ?? ""}
            lang={item.locale}
            dir={item.direction}
            ariaInvalid={Boolean(bodyError)}
            onChange={(html) =>
              updateTranslation(item.locale, () => ({ body: html }))
            }
          />
          <FieldError>{bodyError}</FieldError>
        </Field>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-card">
      <div className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 lg:hidden">
        <Link
          href={pagesListHref}
          className="inline-flex min-w-0 items-center gap-1.5 rounded-sm text-[15px]/5 font-medium text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ChevronLeftIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
          />
          <span className="truncate">{headingTitle}</span>
        </Link>
        {viewPageHref ? (
          <a
            href={viewPageHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1 text-[13px]/5 text-soft-foreground hover:text-foreground"
          >
            View
            <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
          </a>
        ) : null}
      </div>

      <div className="hidden h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-6 lg:flex">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-base/6 font-medium tracking-[-0.012em]">
            {headingTitle}
          </h1>
          {!isVisible ? (
            <span className="inline-flex h-5 shrink-0 items-center rounded-sm bg-secondary px-1.5 text-[11px]/5 font-medium text-muted-foreground">
              Hidden
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <p
            role="status"
            className="me-1 text-xs/4 text-muted-foreground empty:hidden"
          >
            {saveStatus}
          </p>
          {!isNew ? (
            <Button
              type="button"
              variant="outline"
              disabled={isToggling}
              onClick={onToggleVisibility}
              className="h-8 rounded-md px-3 text-[13px]"
            >
              {isVisible ? "Hide" : "Show"}
            </Button>
          ) : null}
          {viewPageHref ? (
            <Button
              variant="outline"
              render={
                <a href={viewPageHref} target="_blank" rel="noreferrer" />
              }
              className="h-8 rounded-md px-3 text-[13px]"
            >
              View page
              <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
            </Button>
          ) : null}
          <Button
            type="submit"
            form={formElementId}
            disabled={isPending}
            className="h-8 rounded-md px-3 text-[13px]"
          >
            {isPending ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>

      <form
        id={formElementId}
        noValidate={languages.length > 1}
        ref={formRef}
        action={formAction}
        onSubmit={(event) => {
          if (isSavingRef.current) event.preventDefault();
          isSavingRef.current = true;
        }}
        className="flex w-full max-w-180 flex-1 flex-col gap-4.5 p-4 md:px-6 md:py-5"
      >
        <input
          type="hidden"
          name="isVisible"
          value={isVisible ? "true" : "false"}
        />
        <input
          type="hidden"
          name="linkInFooterHelp"
          value={linkInFooterHelp ? "true" : "false"}
        />

        {errors.form ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-[13px]/5 text-destructive"
          >
            {errors.form}
          </p>
        ) : null}

        {languages.length > 1 ? (
          <Tabs
            value={language}
            onValueChange={(value) => {
              if (value) setLanguage(value);
            }}
            className="flex flex-col gap-4.5"
          >
            <TabsList variant="line" aria-label="Page language">
              {languages.map((item) => {
                const isMissing =
                  item.locale !== defaultLocale &&
                  !savedValues.translations[item.locale]?.title;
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
              {defaultFields}
            </TabsPanel>
            {languages.slice(1).map((item) => (
              <TabsPanel key={item.locale} value={item.locale} keepMounted>
                {renderTranslationFields(item)}
              </TabsPanel>
            ))}
          </Tabs>
        ) : (
          defaultFields
        )}

        <Field data-invalid={errors.kind ? true : undefined}>
          <FieldLabel
            htmlFor={fieldId("kind")}
            className="text-[13px]/5 font-medium"
          >
            Policy
          </FieldLabel>
          <Select
            name="kind"
            items={kindItems}
            value={kind ?? "none"}
            onValueChange={(value) => {
              if (typeof value === "string") setKind(parseKind(value));
            }}
          >
            <SelectTrigger
              id={fieldId("kind")}
              className="h-8 w-full rounded-md text-[13px] sm:max-w-xs"
              aria-invalid={errors.kind ? true : undefined}
              aria-describedby={
                errors.kind
                  ? `${fieldId("kind-description")} ${fieldId("kind-error")}`
                  : fieldId("kind-description")
              }
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {kindItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <FieldDescription id={fieldId("kind-description")}>
            Marks this page as one of your store&apos;s policies. A store can
            have one page for each.
          </FieldDescription>
          <FieldError id={fieldId("kind-error")}>{errors.kind}</FieldError>
        </Field>

        <label className="flex cursor-pointer items-center gap-2 self-start pt-0.5 text-[13px]/5 text-foreground">
          <Checkbox
            checked={linkInFooterHelp}
            onCheckedChange={(checked) => setLinkInFooterHelp(Boolean(checked))}
          />
          <span>Link from the footer’s Help column</span>
        </label>

        {deleteAction ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <p className="text-xs/4 text-muted-foreground">
              Deleting this page removes any menu or footer links that point to
              it.
            </p>
            <AlertDialog dismissible={!isDeleting}>
              <AlertDialogTrigger
                render={
                  <Button type="button" variant="destructive" size="sm" />
                }
              >
                Delete page
              </AlertDialogTrigger>
              <AlertDialogBackdrop />
              <AlertDialogContent>
                <div className="flex flex-col gap-1.5">
                  <AlertDialogTitle>
                    Delete {savedValues.title || "this page"}?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    Shoppers will no longer be able to visit /pages/
                    {savedValues.slug}, and links to it will be removed.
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
        ) : null}
      </form>

      <div className="sticky bottom-0 z-10 mt-auto flex items-center justify-end gap-2 border-t border-border bg-card px-4 py-3 lg:hidden">
        <p
          role="status"
          className="me-auto text-xs/4 text-muted-foreground empty:hidden"
        >
          {saveStatus}
        </p>
        {!isNew ? (
          <Button
            type="button"
            variant="outline"
            disabled={isToggling}
            onClick={onToggleVisibility}
            className="h-8 rounded-md px-3 text-[13px]"
          >
            {isVisible ? "Hide" : "Show"}
          </Button>
        ) : null}
        <Button
          type="submit"
          form={formElementId}
          disabled={isPending}
          className="h-8 rounded-md px-3 text-[13px]"
        >
          {isPending ? "Saving…" : "Save"}
        </Button>
      </div>
    </div>
  );
}
