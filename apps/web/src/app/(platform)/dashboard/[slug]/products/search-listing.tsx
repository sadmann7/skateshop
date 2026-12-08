import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";
import { Textarea } from "@skateshop/ui/components/textarea";
import { cn } from "@skateshop/ui/lib/utils";

import { searchDescriptionLength, searchTitleLength } from "@/lib/product-form";
import {
  getProductSearchDescription,
  getProductSearchTitle,
} from "@/lib/product-metadata";

interface TextLanguage {
  lang: string;
  dir?: string;
}

interface SearchListingFallback {
  name: string;
  description: string;
  seoTitle: string;
  seoDescription: string;
  titleLanguage: TextLanguage;
  descriptionLanguage: TextLanguage;
}

interface SearchListingFieldsProps {
  id: (field: "seoTitle" | "seoDescription") => string;
  name: (field: "seoTitle" | "seoDescription") => string;
  languageLabel?: string;
  lang: string;
  dir?: string;
  storeName: string;
  url: string;
  fallback: SearchListingFallback;
  seoTitle: string;
  seoDescription: string;
  errors: { seoTitle?: string; seoDescription?: string };
  onSeoTitleChange: (value: string) => void;
  onSeoDescriptionChange: (value: string) => void;
}

export function SearchListingFields({
  id,
  name,
  languageLabel,
  lang,
  dir,
  storeName,
  url,
  fallback,
  seoTitle,
  seoDescription,
  errors,
  onSeoTitleChange,
  onSeoDescriptionChange,
}: SearchListingFieldsProps) {
  const fallbackTitle = getProductSearchTitle(
    {
      name: fallback.name || "Product name",
      seoTitle: fallback.seoTitle.trim() || null,
    },
    storeName,
  );
  const fallbackDescription = getProductSearchDescription({
    description: fallback.description.trim() || null,
    seoDescription: fallback.seoDescription.trim() || null,
  });
  const typedTitle = seoTitle.trim();
  const typedDescription = seoDescription.trim();
  const titleLanguage = typedTitle ? { lang, dir } : fallback.titleLanguage;
  const descriptionLanguage = typedDescription
    ? { lang, dir }
    : fallback.descriptionLanguage;
  const previewDescription = typedDescription || fallbackDescription;
  const descriptionId = `${id("seoTitle")}-listing`;
  const suffix = languageLabel ? ` in ${languageLabel}` : "";

  return (
    <FieldSet className="min-w-0">
      <FieldLegend variant="label">Search listing{suffix}</FieldLegend>
      <FieldDescription id={descriptionId}>
        How the product shows in search results and shared links. Empty fields
        use the name and description.
      </FieldDescription>

      <figure
        aria-label={`Search result preview${suffix}`}
        className="flex flex-col gap-1 rounded-lg border border-border bg-card px-4 py-3.5"
      >
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex size-6.5 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-foreground"
          >
            {storeName.slice(0, 1).toUpperCase()}
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-[0.8125rem] leading-4.5 text-foreground">
              {storeName}
            </span>
            <span
              dir="ltr"
              translate="no"
              className="truncate text-xs leading-4 text-muted-foreground"
            >
              {url}
            </span>
          </div>
        </div>
        <p
          lang={titleLanguage.lang}
          dir={titleLanguage.dir}
          className="truncate pt-1 text-lg leading-6.5 text-cobalt"
        >
          {typedTitle || fallbackTitle}
        </p>
        <p
          lang={previewDescription ? descriptionLanguage.lang : undefined}
          dir={previewDescription ? descriptionLanguage.dir : undefined}
          className={cn(
            "line-clamp-2 text-[0.8125rem] leading-5",
            previewDescription
              ? "text-soft-foreground"
              : "text-muted-foreground",
          )}
        >
          {previewDescription ??
            "Add a description so search engines don't pick text from the page."}
        </p>
      </figure>

      <Field data-invalid={errors.seoTitle ? true : undefined}>
        <FieldLabel htmlFor={id("seoTitle")}>Search title{suffix}</FieldLabel>
        <Input
          id={id("seoTitle")}
          name={name("seoTitle")}
          maxLength={searchTitleLength.max}
          autoComplete="off"
          lang={lang}
          dir={dir}
          placeholder={
            fallback.titleLanguage.dir === dir ? fallbackTitle : undefined
          }
          value={seoTitle}
          aria-invalid={errors.seoTitle ? true : undefined}
          aria-describedby={[
            descriptionId,
            `${id("seoTitle")}-count`,
            errors.seoTitle && `${id("seoTitle")}-error`,
          ]
            .filter(Boolean)
            .join(" ")}
          onChange={(event) => onSeoTitleChange(event.target.value)}
        />
        <CharacterCount
          id={`${id("seoTitle")}-count`}
          length={seoTitle.trim().length}
          recommended={searchTitleLength.recommended}
        />
        <FieldError id={`${id("seoTitle")}-error`}>
          {errors.seoTitle}
        </FieldError>
      </Field>

      <Field data-invalid={errors.seoDescription ? true : undefined}>
        <FieldLabel htmlFor={id("seoDescription")}>
          Search description{suffix}
        </FieldLabel>
        <Textarea
          id={id("seoDescription")}
          name={name("seoDescription")}
          rows={3}
          maxLength={searchDescriptionLength.max}
          lang={lang}
          dir={dir}
          placeholder={
            fallback.descriptionLanguage.dir === dir
              ? (fallbackDescription ?? undefined)
              : undefined
          }
          value={seoDescription}
          className="min-h-20 resize-y"
          aria-invalid={errors.seoDescription ? true : undefined}
          aria-describedby={[
            descriptionId,
            `${id("seoDescription")}-count`,
            errors.seoDescription && `${id("seoDescription")}-error`,
          ]
            .filter(Boolean)
            .join(" ")}
          onChange={(event) => onSeoDescriptionChange(event.target.value)}
        />
        <CharacterCount
          id={`${id("seoDescription")}-count`}
          length={seoDescription.trim().length}
          recommended={searchDescriptionLength.recommended}
        />
        <FieldError id={`${id("seoDescription")}-error`}>
          {errors.seoDescription}
        </FieldError>
      </Field>
    </FieldSet>
  );
}

function CharacterCount({
  id,
  length,
  recommended,
}: {
  id: string;
  length: number;
  recommended: number;
}) {
  const isOver = length > recommended;
  return (
    <p
      id={id}
      className={cn(
        "text-xs leading-4 tabular-nums",
        isOver ? "text-warning" : "text-muted-foreground",
      )}
    >
      {length} of {recommended} characters
      {isOver ? " · search engines may cut it off" : null}
    </p>
  );
}
