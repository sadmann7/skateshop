"use client";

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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@skateshop/ui/components/select";
import { Textarea } from "@skateshop/ui/components/textarea";
import { ImageUpIcon, XIcon } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  type ReactNode,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { maxProductImageBytes, productImageTypes } from "@/lib/product-images";
import { toSlug } from "@/lib/slug";

import { type ProductFormState, saveProductAction } from "./actions";
import {
  describeRejectedImages,
  useProductImageUpload,
} from "./product-images";

export interface ProductFormVariant {
  key: string;
  id?: string;
  name: string;
  sku: string;
  price: string;
  inventory: string;
  loadedInventory?: string;
  isOrdered: boolean;
}

export interface ProductFormValues {
  status: "draft" | "active" | "archived";
  name: string;
  slug: string;
  description: string;
  variants: ProductFormVariant[];
}

interface ProductFormProps {
  storeSlug: string;
  productId: string | null;
  currency: string;
  productUrlPrefix: string;
  initialValues: ProductFormValues;
  maxImages: number;
  images?: ReactNode;
}

const statusItems = [
  { value: "draft", label: "Draft" },
  { value: "active", label: "Active" },
];

const initialState: ProductFormState = {};

function describedBy(...ids: (string | false | undefined)[]) {
  return ids.filter(Boolean).join(" ") || undefined;
}

export function ProductForm({
  storeSlug,
  productId,
  currency,
  productUrlPrefix,
  initialValues,
  maxImages,
  images,
}: ProductFormProps) {
  const router = useRouter();
  const [variants, setVariants] = useState(initialValues.variants);
  const [newImages, setNewImages] = useState<File[]>([]);
  const [imageError, setImageError] = useState("");
  const {
    upload: uploadImages,
    isUploading,
    progress,
  } = useProductImageUpload(storeSlug, maxImages);
  const [state, formAction, isPending] = useActionState(
    async (previous: ProductFormState, formData: FormData) => {
      const result = await saveProductAction(
        storeSlug,
        productId,
        previous,
        formData,
      );
      if (result.createdId) {
        const upload =
          newImages.length > 0
            ? await uploadImages(result.createdId, newImages)
            : null;
        router.replace(
          `/dashboard/${storeSlug}/products/${result.createdId}${upload?.error ? "?images=failed" : ""}`,
        );
        return result;
      }
      const submittedKeys = formData.getAll("variantKey");
      const submittedInventories = formData.getAll("variantInventory");
      const saved = new Map(
        result.variants?.map((variant, index) => [
          submittedKeys[index],
          { ...variant, submittedInventory: submittedInventories[index] },
        ]),
      );
      if (saved.size > 0) {
        setVariants((current) =>
          current.map((variant) => {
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
          }),
        );
      }
      return result;
    },
    initialState,
  );
  const [name, setName] = useState(initialValues.name);
  const [slug, setSlug] = useState(initialValues.slug);
  const [hasEditedSlug, setHasEditedSlug] = useState(productId !== null);
  const [description, setDescription] = useState(initialValues.description);
  const [status, setStatus] = useState(initialValues.status);
  const nextKey = useRef(variants.length);
  const formId = useId();

  const errors = state.errors ?? {};
  const isArchived = status === "archived";

  useEffect(() => {
    const invalid = Object.keys(state.errors ?? {})[0];
    if (!invalid) return;
    const [field, index, part] = invalid.split(".");
    const id =
      field === "variants" && index && part
        ? `${formId}-variant-${index}-${part}`
        : `${formId}-${field}`;
    const element =
      document.getElementById(id) ??
      document.getElementById(`${formId}-variants`);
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
      },
    ]);
  }

  const fieldId = (field: string) => `${formId}-${field}`;
  const variantFieldId = (index: number, part: string) =>
    `${formId}-variant-${index}-${part}`;

  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-8">
      {errors.form && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      <FieldGroup>
        <Field data-invalid={errors.name ? true : undefined}>
          <FieldLabel htmlFor={fieldId("name")}>Name</FieldLabel>
          <Input
            id={fieldId("name")}
            name="name"
            required
            maxLength={120}
            value={name}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={describedBy(errors.name && fieldId("name-error"))}
            onChange={(event) => {
              setName(event.target.value);
              if (!hasEditedSlug) setSlug(toSlug(event.target.value));
            }}
          />
          <FieldError id={fieldId("name-error")}>{errors.name}</FieldError>
        </Field>

        <Field data-invalid={errors.slug ? true : undefined}>
          <FieldLabel htmlFor={fieldId("slug")}>URL</FieldLabel>
          <div className="flex items-center gap-2">
            <span
              id={fieldId("slug-prefix")}
              dir="ltr"
              className="shrink-0 text-sm text-muted-foreground"
            >
              {productUrlPrefix}/
            </span>
            <Input
              id={fieldId("slug")}
              name="slug"
              required
              maxLength={100}
              autoCapitalize="none"
              spellCheck={false}
              dir="ltr"
              value={slug}
              aria-invalid={errors.slug ? true : undefined}
              aria-describedby={describedBy(
                fieldId("slug-prefix"),
                fieldId("slug-description"),
                errors.slug && fieldId("slug-error"),
              )}
              onChange={(event) => {
                setHasEditedSlug(true);
                setSlug(event.target.value.toLowerCase());
              }}
            />
          </div>
          <FieldDescription id={fieldId("slug-description")}>
            Lowercase letters, numbers and hyphens.
          </FieldDescription>
          <FieldError id={fieldId("slug-error")}>{errors.slug}</FieldError>
        </Field>

        <Field data-invalid={errors.description ? true : undefined}>
          <FieldLabel htmlFor={fieldId("description")}>Description</FieldLabel>
          <Textarea
            id={fieldId("description")}
            name="description"
            rows={4}
            maxLength={5000}
            value={description}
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

        {isArchived ? (
          <input type="hidden" name="status" value="archived" />
        ) : (
          <Field data-invalid={errors.status ? true : undefined}>
            <FieldLabel htmlFor={fieldId("status")}>Status</FieldLabel>
            <Select
              name="status"
              required
              items={statusItems}
              value={status}
              onValueChange={(value) => {
                if (value === "draft" || value === "active") setStatus(value);
              }}
            >
              <SelectTrigger
                id={fieldId("status")}
                className="w-full sm:w-48"
                aria-invalid={errors.status ? true : undefined}
                aria-describedby={describedBy(
                  fieldId("status-description"),
                  errors.status && fieldId("status-error"),
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {statusItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldDescription id={fieldId("status-description")}>
              Only active products show in the store.
            </FieldDescription>
            <FieldError id={fieldId("status-error")}>
              {errors.status}
            </FieldError>
          </Field>
        )}
      </FieldGroup>

      {images ?? (
        <FieldSet>
          <FieldLegend>Images</FieldLegend>
          <FieldDescription>
            The first image shows in the store's product list. They upload when
            you create the product.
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

      <FieldSet data-invalid={errors.variants ? true : undefined}>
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
            const error = (part: string) => errors[`variants.${index}.${part}`];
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
                    { part: "name", label: "Variant", input: "variantName" },
                    { part: "sku", label: "SKU", input: "variantSku" },
                    { part: "price", label: "Price", input: "variantPrice" },
                    {
                      part: "inventory",
                      label: "Stock",
                      input: "variantInventory",
                    },
                  ] as const
                ).map(({ part, label, input }) => (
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
                      placeholder={
                        part === "name"
                          ? "Default"
                          : part === "sku"
                            ? "Optional"
                            : undefined
                      }
                      autoCapitalize={part === "sku" ? "characters" : undefined}
                      spellCheck={part === "name" ? undefined : false}
                      value={variant[part]}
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
                      onClick={() =>
                        setVariants((current) =>
                          current.filter((item) => item.key !== variant.key),
                        )
                      }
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
          <Button type="button" variant="outline" onClick={addVariant}>
            Add variant
          </Button>
        </div>
      </FieldSet>

      <div className="flex items-center gap-4">
        <Button type="submit" disabled={isPending}>
          {isUploading
            ? progress === 100
              ? "Saving images…"
              : `Uploading images… ${progress ?? 0}%`
            : isPending
              ? "Saving…"
              : productId
                ? "Save changes"
                : "Create product"}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {!isPending && state.savedAt ? "Saved." : null}
        </p>
      </div>
    </form>
  );
}

function PendingImagePreview({ file }: { file: File }) {
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      if (typeof reader.result === "string") setUrl(reader.result);
    });
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);

  if (!url) return null;
  return <Image src={url} alt="" fill unoptimized className="object-cover" />;
}
