"use client";

import {
  maxPostAuthorLength,
  maxPostCoverAltLength,
  maxPostExcerptLength,
  normalizePostTags,
} from "@skateshop/db/posts";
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
import { DatePicker } from "@skateshop/ui/components/date-picker";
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
import { Textarea } from "@skateshop/ui/components/textarea";
import { TimeInput } from "@skateshop/ui/components/time-input";
import { useShortcut } from "@skateshop/ui/hooks/use-shortcut";
import { cn } from "@skateshop/ui/lib/utils";
import { ArrowUpRightIcon, ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";

import type { StoreLanguage } from "@/lib/locales";

import { RichTextEditor } from "@/components/rich-text-editor";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { maxPageTitle } from "@/lib/page-form";
import {
  getPostSlugError,
  getPostState,
  postTranslationField,
  splitPostTags,
} from "@/lib/post-form";
import {
  editProductHandle,
  type ProductHandle,
  renameProductHandle,
} from "@/lib/product-handle";

import type { PostFormText, PostFormValues } from "./post-values";

import { type PostFormState, savePostAction } from "./actions";
import { CoverImageField } from "./cover-image-field";
import { formatPostDate } from "./post-date";

interface TranslationState {
  title: string;
  handle: ProductHandle;
  excerpt: string;
  body: string;
  coverImageAlt: string;
}

interface PostEditorProps {
  storeSlug: string;
  imageOrigin: string | null;
  postId: string | null;
  storeUrl: string;
  storeUrlPreview: string;
  languages: StoreLanguage[];
  initialValues: PostFormValues;
  deleteAction?: () => Promise<void>;
}

const initialState: PostFormState = {};

const statusItems = [
  { value: "draft", label: "Draft" },
  { value: "published", label: "Published" },
];

const emptyTranslation: TranslationState = {
  title: "",
  handle: { value: "", isEdited: false },
  excerpt: "",
  body: "",
  coverImageAlt: "",
};

function subscribe() {
  return () => {};
}

function getTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function getServerTimeZone() {
  return "UTC";
}

function toDateTimeInput(iso: string | null, timeZone: string) {
  if (!iso) return "";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

function fromDateTimeInput(value: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function startOfMinute() {
  const date = new Date();
  date.setSeconds(0, 0);
  return date.toISOString();
}

function toTranslationStates(
  translations: PostFormValues["translations"],
): Partial<Record<string, TranslationState>> {
  return Object.fromEntries(
    Object.entries(translations).map(([locale, translation]) => [
      locale,
      translation && {
        title: translation.title,
        excerpt: translation.excerpt,
        body: translation.body,
        coverImageAlt: translation.coverImageAlt,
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
): PostFormValues["translations"] {
  return Object.fromEntries(
    Object.entries(translations).map(([locale, translation]) => [
      locale,
      translation && {
        title: translation.title,
        slug: translation.handle.value,
        excerpt: translation.excerpt,
        body: translation.body,
        coverImageAlt: translation.coverImageAlt,
      },
    ]),
  );
}

function hasText(translation: PostFormText | undefined) {
  return Boolean(
    translation?.title ||
    translation?.slug ||
    translation?.excerpt ||
    translation?.body ||
    translation?.coverImageAlt,
  );
}

function getValuesKey(values: PostFormValues) {
  return JSON.stringify([
    values.title,
    values.slug,
    values.excerpt,
    values.body,
    values.coverImageAlt,
    values.status,
    values.status === "published" ? values.publishedAt : null,
    values.coverImageUrl,
    values.authorName.trim(),
    normalizePostTags(splitPostTags(values.tags)),
    Object.entries(values.translations)
      .filter(([, translation]) => hasText(translation))
      .map(([locale, translation]) => [locale, translation]),
  ]);
}

function getErrorLocale(key: string, defaultLocale: string) {
  const [field, locale] = key.split(".");
  if (field === "translations") return locale;
  if (
    field === "title" ||
    field === "slug" ||
    field === "excerpt" ||
    field === "body" ||
    field === "coverImageAlt" ||
    field === "coverImageUrl"
  ) {
    return defaultLocale;
  }
  return undefined;
}

function buildPostUrl(
  storeUrl: string,
  slug: string,
  locale: string,
  defaultLocale: string,
) {
  const base = storeUrl.replace(/\/$/, "");
  const localePrefix = locale === defaultLocale ? "" : `/${locale}`;
  return `${base}${localePrefix}/blog/${encodeURIComponent(slug)}`;
}

export function PostEditor({
  storeSlug,
  imageOrigin,
  postId,
  storeUrl,
  storeUrlPreview,
  languages,
  initialValues,
  deleteAction,
}: PostEditorProps) {
  const defaultLanguage = languages[0];
  const defaultLocale = defaultLanguage?.locale ?? "en";
  const [language, setLanguage] = useState<string>(defaultLocale);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const formRef = useRef<HTMLFormElement>(null);
  const isSavingRef = useRef(false);
  const formId = useId();
  const timeZone = useSyncExternalStore(
    subscribe,
    getTimeZone,
    getServerTimeZone,
  );
  const [now, setNow] = useState(() => new Date());
  const blogListHref = `/dashboard/${storeSlug}/storefront/blog`;
  const [savedValues, setSavedValues] = useState(initialValues);
  const [title, setTitle] = useState(initialValues.title);
  const [handle, setHandle] = useState<ProductHandle>({
    value: initialValues.slug,
    isEdited: postId !== null,
  });
  const [isHandleTouched, setIsHandleTouched] = useState(false);
  const [touchedHandles, setTouchedHandles] = useState<string[]>([]);
  const [excerpt, setExcerpt] = useState(initialValues.excerpt);
  const [body, setBody] = useState(initialValues.body);
  const [coverImageAlt, setCoverImageAlt] = useState(
    initialValues.coverImageAlt,
  );
  const [status, setStatus] = useState(initialValues.status);
  const [publishedAt, setPublishedAt] = useState(initialValues.publishedAt);
  const [pendingPublishDate, setPendingPublishDate] = useState<string | null>(
    null,
  );
  const [cover, setCover] = useState({
    url: initialValues.coverImageUrl,
    key: initialValues.coverImageKey,
    proof: "",
  });
  const [authorName, setAuthorName] = useState(initialValues.authorName);
  const [tags, setTags] = useState(initialValues.tags);
  const [translations, setTranslations] = useState(() =>
    toTranslationStates(initialValues.translations),
  );
  const [isDeleting, startDeleting] = useTransition();

  const currentValues: PostFormValues = {
    title,
    slug: handle.value,
    excerpt,
    body,
    coverImageAlt,
    status,
    publishedAt,
    coverImageUrl: cover.url,
    coverImageKey: cover.key,
    authorName,
    tags,
    translations: fromTranslationStates(translations),
  };

  const [state, formAction, isPending] = useActionState(
    async (previous: PostFormState, formData: FormData) => {
      const result = await savePostAction(
        storeSlug,
        postId,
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
          `/dashboard/${storeSlug}/storefront/blog/${result.createdId}`,
        );
        return result;
      }
      if (result.savedAt) {
        setSavedValues(currentValues);
        setNow(new Date());
        if (pathname === blogListHref && searchParams.get("post") !== postId) {
          router.replace(`${blogListHref}?post=${postId}`, { scroll: false });
        } else {
          router.refresh();
        }
      }
      return result;
    },
    initialState,
  );

  const errors = state.errors ?? {};
  const isNew = postId === null;
  const isDirty = getValuesKey(currentValues) !== getValuesKey(savedValues);
  const handleError =
    (isHandleTouched ? getPostSlugError(handle.value) : null) ?? errors.slug;
  const headingTitle = isNew
    ? title.trim() || "New post"
    : savedValues.title || "Untitled post";
  const saveStatus = isPending
    ? "Saving…"
    : isDirty
      ? "Unsaved changes"
      : state.savedAt
        ? "Saved"
        : "";
  const savedState = getPostState(
    {
      status: savedValues.status,
      publishedAt: savedValues.publishedAt
        ? new Date(savedValues.publishedAt)
        : null,
    },
    now,
  );
  const draftState = getPostState(
    { status, publishedAt: publishedAt ? new Date(publishedAt) : null },
    now,
  );

  const activeLocaleSlug =
    language === defaultLocale
      ? savedValues.slug
      : savedValues.translations[language]?.slug || savedValues.slug;
  const viewPostHref =
    !isNew && savedValues.slug && savedState === "published"
      ? buildPostUrl(storeUrl, activeLocaleSlug, language, defaultLocale)
      : null;

  useShortcut("mod+s", () => formRef.current?.requestSubmit(), {
    when: () => !isPending,
    description: isNew ? "Create post" : "Save post",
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
      const translation = current[locale] ?? emptyTranslation;
      return {
        ...current,
        [locale]: { ...translation, ...changes(translation) },
      };
    });
  }

  const fieldId = (field: string) => `${formId}-${field}`;
  const formElementId = fieldId("form");
  const tagPreview = normalizePostTags(splitPostTags(tags));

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
          placeholder="Summer hours"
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
            {storeUrlPreview}/blog/
          </span>
          <span className="shrink-0 font-mono text-[13px] text-muted-foreground sm:hidden">
            /blog/
          </span>
          <input
            id={fieldId("slug")}
            name="slug"
            required
            maxLength={100}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            placeholder="summer-hours"
            value={handle.value}
            aria-invalid={handleError ? true : undefined}
            onChange={(event) =>
              setHandle(editProductHandle(event.target.value))
            }
            onBlur={() => setIsHandleTouched(true)}
            className="h-full min-w-0 flex-1 bg-transparent font-mono text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>
        <FieldError>{handleError}</FieldError>
      </Field>

      <Field data-invalid={errors.excerpt ? true : undefined}>
        <FieldLabel
          htmlFor={fieldId("excerpt")}
          className="text-[13px]/5 font-medium"
        >
          Excerpt
        </FieldLabel>
        <Textarea
          id={fieldId("excerpt")}
          name="excerpt"
          rows={2}
          maxLength={maxPostExcerptLength}
          lang={defaultLocale}
          dir={defaultLanguage?.direction}
          placeholder="A sentence or two for the blog list and link previews."
          value={excerpt}
          aria-invalid={errors.excerpt ? true : undefined}
          onChange={(event) => setExcerpt(event.target.value)}
          className="min-h-15 rounded-md px-2.5 py-1.5 text-[13px]"
        />
        <FieldError>{errors.excerpt}</FieldError>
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
          placeholder="Tell shoppers what's new."
          ariaInvalid={Boolean(errors.body)}
          onChange={setBody}
        />
        <FieldError>{errors.body}</FieldError>
      </Field>

      <CoverImageField
        id={fieldId("coverImageUrl")}
        storeSlug={storeSlug}
        uploadScope={postId ?? "new"}
        imageUrl={cover.url}
        error={errors.coverImageUrl}
        onUploaded={(uploaded) => setCover(uploaded)}
        onRemove={() => setCover({ url: null, key: null, proof: "" })}
      />

      {cover.url ? (
        <Field data-invalid={errors.coverImageAlt ? true : undefined}>
          <FieldLabel
            htmlFor={fieldId("coverImageAlt")}
            className="text-[13px]/5 font-medium"
          >
            Cover image description
          </FieldLabel>
          <Input
            id={fieldId("coverImageAlt")}
            name="coverImageAlt"
            maxLength={maxPostCoverAltLength}
            autoComplete="off"
            lang={defaultLocale}
            dir={defaultLanguage?.direction}
            placeholder="A red cruiser on a crosswalk"
            value={coverImageAlt}
            aria-invalid={errors.coverImageAlt ? true : undefined}
            onChange={(event) => setCoverImageAlt(event.target.value)}
            className="h-8 rounded-md px-2.5 text-[13px]"
          />
          <FieldDescription>
            Screen readers read this out in place of the image.
          </FieldDescription>
          <FieldError>{errors.coverImageAlt}</FieldError>
        </Field>
      ) : null}
    </div>
  );

  function renderTranslationFields(item: StoreLanguage) {
    const translation = translations[item.locale];
    const field = (part: Parameters<typeof postTranslationField>[1]) =>
      postTranslationField(item.locale, part);
    const titleError = errors[field("title")];
    const slugError =
      (touchedHandles.includes(item.locale) &&
      translation?.title &&
      translation.handle.value
        ? getPostSlugError(translation.handle.value)
        : null) ?? errors[field("slug")];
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
              {defaultLanguage?.label} post. Add a title to start.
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
              {storeUrlPreview}/{item.locale}/blog/
            </span>
            <span className="shrink-0 font-mono text-[13px] text-muted-foreground sm:hidden">
              /{item.locale}/blog/
            </span>
            <input
              id={fieldId(field("slug"))}
              name={field("slug")}
              maxLength={100}
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              placeholder={handle.value || "summer-hours"}
              value={translation?.handle.value ?? ""}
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

        <Field data-invalid={errors[field("excerpt")] ? true : undefined}>
          <FieldLabel
            htmlFor={fieldId(field("excerpt"))}
            className="text-[13px]/5 font-medium"
          >
            Excerpt in {item.label}
          </FieldLabel>
          <Textarea
            id={fieldId(field("excerpt"))}
            name={field("excerpt")}
            rows={2}
            maxLength={maxPostExcerptLength}
            lang={item.locale}
            dir={item.direction}
            placeholder={showsDefaultText ? excerpt : undefined}
            value={translation?.excerpt ?? ""}
            aria-invalid={errors[field("excerpt")] ? true : undefined}
            onChange={(event) => {
              const value = event.target.value;
              updateTranslation(item.locale, () => ({ excerpt: value }));
            }}
            className="min-h-15 rounded-md px-2.5 py-1.5 text-[13px]"
          />
          <FieldError>{errors[field("excerpt")]}</FieldError>
        </Field>

        <Field data-invalid={errors[field("body")] ? true : undefined}>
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
            ariaInvalid={Boolean(errors[field("body")])}
            onChange={(html) =>
              updateTranslation(item.locale, () => ({ body: html }))
            }
          />
          <FieldError>{errors[field("body")]}</FieldError>
        </Field>

        {cover.url ? (
          <Field
            data-invalid={errors[field("coverImageAlt")] ? true : undefined}
          >
            <FieldLabel
              htmlFor={fieldId(field("coverImageAlt"))}
              className="text-[13px]/5 font-medium"
            >
              Cover image description in {item.label}
            </FieldLabel>
            <Input
              id={fieldId(field("coverImageAlt"))}
              name={field("coverImageAlt")}
              maxLength={maxPostCoverAltLength}
              autoComplete="off"
              lang={item.locale}
              dir={item.direction}
              placeholder={showsDefaultText ? coverImageAlt : undefined}
              value={translation?.coverImageAlt ?? ""}
              aria-invalid={errors[field("coverImageAlt")] ? true : undefined}
              onChange={(event) => {
                const value = event.target.value;
                updateTranslation(item.locale, () => ({
                  coverImageAlt: value,
                }));
              }}
              className="h-8 rounded-md px-2.5 text-[13px]"
            />
            <FieldError>{errors[field("coverImageAlt")]}</FieldError>
          </Field>
        ) : null}
      </div>
    );
  }

  const [publishDate = null, publishTime = null] = publishedAt
    ? toDateTimeInput(publishedAt, timeZone).split("T")
    : [pendingPublishDate];

  function setPublishParts(date: string | null, time: string | null) {
    setNow(new Date());
    if (date && time) {
      setPublishedAt(fromDateTimeInput(`${date}T${time}`));
      return;
    }
    setPendingPublishDate(date);
    setPublishedAt(null);
  }
  const publishHint =
    status === "draft"
      ? "Only you can see drafts."
      : !publishedAt
        ? null
        : draftState === "scheduled"
          ? `Goes live on ${formatPostDate(new Date(publishedAt), timeZone)}.`
          : `Live since ${formatPostDate(new Date(publishedAt), timeZone)}.`;

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-card">
      <div className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 lg:hidden">
        <Link
          href={blogListHref}
          className="inline-flex min-w-0 items-center gap-1.5 rounded-sm text-[15px]/5 font-medium text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ChevronLeftIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
          />
          <span className="truncate">{headingTitle}</span>
        </Link>
        {viewPostHref ? (
          <a
            href={viewPostHref}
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
        <h1 className="truncate text-base/6 font-medium tracking-[-0.012em]">
          {headingTitle}
        </h1>
        <div className="flex shrink-0 items-center gap-2">
          <p
            role="status"
            className="me-1 text-xs/4 text-muted-foreground empty:hidden"
          >
            {saveStatus}
          </p>
          {viewPostHref ? (
            <Button
              variant="outline"
              render={
                <a href={viewPostHref} target="_blank" rel="noreferrer" />
              }
              className="h-8 rounded-md px-3 text-[13px]"
            >
              View post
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
        <input type="hidden" name="status" value={status} />
        <input
          type="hidden"
          name="publishedAt"
          value={status === "published" ? (publishedAt ?? "") : ""}
        />
        <input type="hidden" name="coverImageUrl" value={cover.url ?? ""} />
        <input type="hidden" name="coverImageKey" value={cover.key ?? ""} />
        <input type="hidden" name="coverImageProof" value={cover.proof} />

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
            <TabsList variant="line" aria-label="Post language">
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

        <div className="grid gap-4.5 sm:grid-cols-2">
          <Field data-invalid={errors.authorName ? true : undefined}>
            <FieldLabel
              htmlFor={fieldId("authorName")}
              className="text-[13px]/5 font-medium"
            >
              Author
            </FieldLabel>
            <Input
              id={fieldId("authorName")}
              name="authorName"
              maxLength={maxPostAuthorLength}
              autoComplete="off"
              placeholder="Maya Ortiz"
              value={authorName}
              aria-invalid={errors.authorName ? true : undefined}
              onChange={(event) => setAuthorName(event.target.value)}
              className="h-8 rounded-md px-2.5 text-[13px]"
            />
            <FieldError>{errors.authorName}</FieldError>
          </Field>

          <Field>
            <FieldLabel
              htmlFor={fieldId("tags")}
              className="text-[13px]/5 font-medium"
            >
              Tags
            </FieldLabel>
            <Input
              id={fieldId("tags")}
              name="tags"
              autoComplete="off"
              autoCapitalize="none"
              placeholder="news, drops"
              value={tags}
              aria-describedby={fieldId("tags-description")}
              onChange={(event) => setTags(event.target.value)}
              className="h-8 rounded-md px-2.5 text-[13px]"
            />
            <FieldDescription
              id={fieldId("tags-description")}
              className="wrap-anywhere"
            >
              {tagPreview.length > 0
                ? `Saved as ${tagPreview.join(", ")}.`
                : "Separate tags with commas. Shoppers can filter the blog by tag."}
            </FieldDescription>
          </Field>
        </div>

        <div className="grid gap-4.5 sm:grid-cols-2">
          <Field data-invalid={errors.status ? true : undefined}>
            <FieldLabel
              htmlFor={fieldId("status")}
              className="text-[13px]/5 font-medium"
            >
              Status
            </FieldLabel>
            <Select
              items={statusItems}
              value={status}
              onValueChange={(value) => {
                if (value !== "draft" && value !== "published") return;
                setStatus(value);
                setNow(new Date());
                if (value === "published" && !publishedAt) {
                  setPublishedAt(startOfMinute());
                }
              }}
            >
              <SelectTrigger
                id={fieldId("status")}
                className="h-8 w-full rounded-md text-[13px]"
                aria-describedby={fieldId("status-description")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {statusItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <FieldDescription id={fieldId("status-description")}>
              {publishHint}
            </FieldDescription>
          </Field>

          {status === "published" ? (
            <Field data-invalid={errors.publishedAt ? true : undefined}>
              <FieldLabel
                id={fieldId("publishedAt-label")}
                htmlFor={fieldId("publishedAt")}
                className="text-[13px]/5 font-medium"
              >
                Publish on
              </FieldLabel>
              <div className="flex gap-2">
                <DatePicker
                  id={fieldId("publishedAt")}
                  value={publishDate}
                  onValueChange={(date) => setPublishParts(date, publishTime)}
                  locale={defaultLanguage?.locale}
                  dir={defaultLanguage?.direction}
                  aria-labelledby={fieldId("publishedAt-label")}
                  aria-invalid={errors.publishedAt ? true : undefined}
                  aria-describedby={fieldId("publishedAt-description")}
                  className="h-8 min-w-0 flex-1 rounded-md px-2.5 text-[13px]"
                />
                <TimeInput
                  aria-label="Publish time"
                  value={publishTime}
                  onValueChange={(time) => setPublishParts(publishDate, time)}
                  required
                  locale={defaultLanguage?.locale}
                  aria-invalid={errors.publishedAt ? true : undefined}
                  aria-describedby={fieldId("publishedAt-description")}
                  className="h-8 w-auto shrink-0 rounded-md px-2.5 text-[13px]"
                />
              </div>
              <FieldDescription id={fieldId("publishedAt-description")}>
                A later time schedules the post. Times are in {timeZone}.
              </FieldDescription>
              <FieldError>{errors.publishedAt}</FieldError>
            </Field>
          ) : null}
        </div>

        {deleteAction ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <p className="text-xs/4 text-muted-foreground">
              Deleting a post can&apos;t be undone.
            </p>
            <AlertDialog dismissible={!isDeleting}>
              <AlertDialogTrigger
                render={
                  <Button type="button" variant="destructive" size="sm" />
                }
              >
                Delete post
              </AlertDialogTrigger>
              <AlertDialogBackdrop />
              <AlertDialogContent>
                <div className="flex flex-col gap-1.5">
                  <AlertDialogTitle>
                    Delete {savedValues.title || "this post"}?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    Shoppers will no longer be able to read /blog/
                    {savedValues.slug}.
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
