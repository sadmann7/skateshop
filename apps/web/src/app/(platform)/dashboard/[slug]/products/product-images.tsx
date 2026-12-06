"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  FieldDescription,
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
  type FileRejection,
} from "@skateshop/ui/components/file-input";
import { Input } from "@skateshop/ui/components/input";
import { Label } from "@skateshop/ui/components/label";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ImageUpIcon,
  XIcon,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";

import {
  FileUploadStatus,
  PendingImagePreview,
} from "@/components/file-upload-status";
import {
  maxImageAltLength,
  maxProductImageBytes,
  productImageTypes,
} from "@/lib/product-images";
import { uploadFiles } from "@/lib/uploadthing";
import {
  cancelFileUpload,
  clearSavedFileUploads,
  isFileUploadSettling,
  startFileUpload,
  useFileUploads,
} from "@/lib/use-file-uploads";

import {
  placeUploadedImagesAction,
  removeProductImageAction,
  reorderProductImagesAction,
  setProductImageAltAction,
} from "./actions";

export interface ProductImageItem {
  id: string;
  url: string;
  alt: string | null;
}

interface ProductImagesProps {
  storeSlug: string;
  productId: string;
  productName: string;
  maxImages: number;
  images: ProductImageItem[];
}

interface FocusTarget {
  imageId: string;
  index: number;
  control: "earlier" | "later" | "remove";
}

async function attempt<T>(action: () => Promise<T>) {
  try {
    return await action();
  } catch {
    return null;
  }
}

export const rejectionMessages: Record<string, string> = {
  "file-type": "isn't a JPEG, PNG, WebP or AVIF image",
  "file-too-large": "is larger than 4 MB",
  "too-many-files": "would go over the image limit",
};

export function describeRejectedImages(rejected: FileRejection[]) {
  return rejected
    .map(
      ({ file, reasons }) =>
        `${file.name} ${rejectionMessages[reasons[0] ?? ""] ?? "can't be added"}.`,
    )
    .join(" ");
}

function uploadProductImage(
  storeSlug: string,
  productId: string,
  maxImages: number,
  file: File,
) {
  return startFileUpload<string>(
    productId,
    file,
    async ({ signal, onProgress }) => {
      const [uploaded] = await uploadFiles("productImage", {
        files: [file],
        input: { storeSlug, productId },
        signal,
        onUploadProgress: ({ progress }) => onProgress(progress),
      });
      const saved = uploaded?.serverData;
      const imageId = saved?.imageId;
      if (imageId) return { value: imageId };
      return {
        error:
          saved?.error === "too-many"
            ? `A product can have up to ${maxImages} images.`
            : saved?.error === "not-found"
              ? "This product changed or was removed. Reload the page."
              : "The image didn't finish saving. Try again.",
      };
    },
    "The upload failed. Check your connection and try again.",
    (imageId) => imageId,
  );
}

export async function uploadProductImages(
  storeSlug: string,
  productId: string,
  maxImages: number,
  files: File[],
) {
  const results = await Promise.all(
    files.map((file) =>
      uploadProductImage(storeSlug, productId, maxImages, file),
    ),
  );
  const addedIds = results.filter(
    (imageId): imageId is string => typeof imageId === "string",
  );
  if (addedIds.length > 1) {
    // Each file takes the next position as its upload finishes, which can differ from the order picked.
    await attempt(() =>
      placeUploadedImagesAction(storeSlug, productId, addedIds),
    );
  }
  return addedIds.length;
}

export function ProductImages({
  storeSlug,
  productId,
  productName,
  maxImages,
  images,
}: ProductImagesProps) {
  const router = useRouter();
  const id = useId();
  const [optimisticImages, setOptimisticImages] = useOptimistic(images);
  const [, startTransition] = useTransition();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const focusTarget = useRef<FocusTarget | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const restoreTriggerFocus = useRef(false);
  const wasUploading = useRef(false);
  const { uploads, isUploading } = useFileUploads(productId);
  const imageIds = optimisticImages.map((image) => image.id);
  const pendingFiles = [...uploads].flatMap(([file, state]) =>
    state.status === "saved" && imageIds.includes(state.id) ? [] : [file],
  );

  useEffect(() => {
    clearSavedFileUploads(
      productId,
      images.map((image) => image.id),
    );
  }, [productId, images]);

  const remaining = maxImages - optimisticImages.length - pendingFiles.length;
  const controlId = (imageId: string, control: string) =>
    `${id}-${imageId}-${control}`;

  useEffect(() => {
    if (wasUploading.current && !isUploading && restoreTriggerFocus.current) {
      restoreTriggerFocus.current = false;
      if (document.activeElement === document.body) {
        triggerRef.current?.focus();
      }
    }
    wasUploading.current = isUploading;
    const pending = focusTarget.current;
    if (!pending || optimisticImages[pending.index]?.id !== pending.imageId) {
      return;
    }
    const { imageId, control } = pending;
    focusTarget.current = null;
    const other = control === "earlier" ? "later" : "earlier";
    const button = document.getElementById(`${id}-${imageId}-${control}`);
    const target =
      button instanceof HTMLButtonElement && !button.disabled
        ? button
        : document.getElementById(`${id}-${imageId}-${other}`);
    target?.focus();
  });

  async function upload(files: File[]) {
    if (files.length === 0) return;
    setError("");
    setStatus("");
    restoreTriggerFocus.current = triggerRef.current === document.activeElement;
    const addedCount = await uploadProductImages(
      storeSlug,
      productId,
      maxImages,
      files,
    );
    if (addedCount > 0) {
      setStatus(
        addedCount === 1 ? "Image added." : `${addedCount} images added.`,
      );
    }
    router.refresh();
  }

  function move(index: number, offset: -1 | 1) {
    const order = optimisticImages.map((image) => image.id);
    const [moved] = order.splice(index, 1);
    if (!moved) return;
    order.splice(index + offset, 0, moved);

    setError("");
    focusTarget.current = {
      imageId: moved,
      index: index + offset,
      control: offset === -1 ? "earlier" : "later",
    };
    startTransition(async () => {
      setOptimisticImages((current) =>
        order.flatMap((imageId) =>
          current.filter((image) => image.id === imageId),
        ),
      );
      const isSaved = await attempt(() =>
        reorderProductImagesAction(storeSlug, productId, order),
      );
      if (isSaved) {
        setStatus(`Image moved to position ${index + offset + 1}.`);
      } else {
        setError("The images changed. Reload the page and try again.");
      }
    });
  }

  function remove(index: number) {
    const image = optimisticImages[index];
    if (!image) return;
    const after = optimisticImages[index + 1];
    const next = after ?? optimisticImages[index - 1];

    setError("");
    if (next) {
      focusTarget.current = {
        imageId: next.id,
        index: after ? index : index - 1,
        control: "remove",
      };
    } else triggerRef.current?.focus();
    startTransition(async () => {
      setOptimisticImages((current) =>
        current.filter((item) => item.id !== image.id),
      );
      const isRemoved = await attempt(() =>
        removeProductImageAction(storeSlug, productId, image.id),
      );
      if (isRemoved) setStatus("Image removed.");
      else setError("The image couldn't be removed. Reload the page.");
    });
  }

  return (
    <FieldSet className="max-w-2xl">
      <FieldLegend>Images</FieldLegend>
      <FieldDescription>
        The first image shows in the store's product list. Changes here save
        right away.
      </FieldDescription>

      {optimisticImages.length > 0 && (
        <ol className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {optimisticImages.map((image, index) => (
            <li
              key={image.id}
              role="group"
              aria-label={`Image ${index + 1} of ${optimisticImages.length}`}
              className="flex flex-col gap-3 rounded-xl border bg-card p-3"
            >
              <div className="relative aspect-square overflow-hidden rounded-lg bg-muted">
                <Image
                  src={image.url}
                  alt={image.alt ?? ""}
                  fill
                  sizes="(min-width: 640px) 200px, 45vw"
                  className="object-cover"
                />
                {index === 0 && (
                  <span className="absolute inset-s-2 top-2 rounded-md bg-background/90 px-1.5 py-0.5 text-xs font-medium">
                    Main
                  </span>
                )}
              </div>
              <ImageAltField
                key={image.id}
                inputId={controlId(image.id, "alt")}
                index={index}
                productName={productName}
                savedAlt={image.alt ?? ""}
                onSave={(alt) =>
                  startTransition(async () => {
                    setError("");
                    const isSaved = await attempt(() =>
                      setProductImageAltAction(
                        storeSlug,
                        productId,
                        image.id,
                        alt,
                      ),
                    );
                    if (isSaved) setStatus("Alt text saved.");
                    else setError("The alt text couldn't be saved.");
                  })
                }
              />
              <div className="flex items-center gap-1">
                <Button
                  id={controlId(image.id, "earlier")}
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={index === 0}
                  aria-label={`Move image ${index + 1} earlier`}
                  onClick={() => move(index, -1)}
                >
                  <ArrowLeftIcon
                    aria-hidden="true"
                    className="rtl:rotate-180"
                  />
                </Button>
                <Button
                  id={controlId(image.id, "later")}
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={index === optimisticImages.length - 1}
                  aria-label={`Move image ${index + 1} later`}
                  onClick={() => move(index, 1)}
                >
                  <ArrowRightIcon
                    aria-hidden="true"
                    className="rtl:rotate-180"
                  />
                </Button>
                <Button
                  id={controlId(image.id, "remove")}
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="ms-auto"
                  aria-label={`Remove image ${index + 1}`}
                  onClick={() => remove(index)}
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}

      {remaining > 0 || pendingFiles.length > 0 ? (
        <FileInput
          multiple
          className="flex flex-col gap-4"
          value={pendingFiles}
          accept={[...productImageTypes]}
          maxSize={maxProductImageBytes}
          maxFiles={maxImages - optimisticImages.length}
          announcement={() => null}
          onValueChange={(_, details) => {
            if (
              details.removed.some((file) =>
                isFileUploadSettling(uploads.get(file)),
              )
            ) {
              details.cancel();
              return;
            }
            for (const file of details.removed) {
              cancelFileUpload(productId, file);
            }
            void upload(details.added);
          }}
          onReject={(rejected) => setError(describeRejectedImages(rejected))}
        >
          <FileInputList
            aria-label="Images uploading"
            className="grid grid-cols-2 gap-4 empty:hidden sm:grid-cols-3"
          >
            <FileInputItem className="flex flex-col gap-3 rounded-xl border bg-card p-3 outline-none focus-visible:ring-3 focus-visible:ring-ring">
              {({ file }) => {
                const state = uploads.get(file);
                return (
                  <>
                    <div className="relative aspect-square overflow-hidden rounded-lg bg-muted">
                      <PendingImagePreview
                        file={file}
                        className={
                          state?.status === "failed" ? "opacity-50" : undefined
                        }
                      />
                      {isFileUploadSettling(state) ? null : (
                        <FileInputItemRemove className="absolute inset-e-2 top-2 flex size-7 items-center justify-center rounded-md bg-background/90 text-foreground transition-colors hover:bg-background focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                          <XIcon aria-hidden="true" className="size-4" />
                        </FileInputItemRemove>
                      )}
                    </div>
                    <p className="truncate text-xs" dir="auto">
                      {file.name}
                    </p>
                    {state ? (
                      <FileUploadStatus
                        state={state}
                        fileName={file.name}
                        onRetry={() => void upload([file])}
                      />
                    ) : null}
                  </>
                );
              }}
            </FileInputItem>
          </FileInputList>
          {remaining > 0 ? (
            <FileInputDropzone>
              <ImageUpIcon
                aria-hidden="true"
                className="size-6 text-muted-foreground"
              />
              <p>Drop images here.</p>
              <FileInputTrigger ref={triggerRef}>
                Choose images
              </FileInputTrigger>
              <p className="text-muted-foreground">
                JPEG, PNG, WebP or AVIF, up to 4 MB each.{" "}
                <span className="whitespace-nowrap">
                  {remaining} of {maxImages} left.
                </span>
              </p>
            </FileInputDropzone>
          ) : null}
        </FileInput>
      ) : (
        <p className="text-sm text-muted-foreground">
          This product has the most images it can have. Remove one to add
          another.
        </p>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <p role="status" className="sr-only">
        {status}
      </p>
    </FieldSet>
  );
}

function ImageAltField({
  inputId,
  index,
  productName,
  savedAlt,
  onSave,
}: {
  inputId: string;
  index: number;
  productName: string;
  savedAlt: string;
  onSave: (alt: string) => void;
}) {
  const [alt, setAlt] = useState(savedAlt);
  const [lastSavedAlt, setLastSavedAlt] = useState(savedAlt);
  if (savedAlt !== lastSavedAlt) {
    setLastSavedAlt(savedAlt);
    if (alt.trim() === savedAlt) setAlt(savedAlt);
  }

  function save() {
    if (alt.trim() !== savedAlt) onSave(alt);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={inputId} className="text-xs">
        Alt text
        <span className="sr-only"> for image {index + 1}</span>
      </Label>
      <Input
        id={inputId}
        value={alt}
        maxLength={maxImageAltLength}
        placeholder={
          index === 0 && productName ? productName : "Describe the image"
        }
        onChange={(event) => setAlt(event.target.value)}
        onBlur={save}
        onKeyDown={(event) => {
          if (event.key === "Escape") setAlt(savedAlt);
          if (event.key === "Enter") {
            event.preventDefault();
            save();
          }
        }}
      />
    </div>
  );
}
