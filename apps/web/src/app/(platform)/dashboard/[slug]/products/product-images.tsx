"use client";

import { Button } from "@skateshop/ui/components/button";
import { Checkbox } from "@skateshop/ui/components/checkbox";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@skateshop/ui/components/dialog";
import { Field, FieldLabel } from "@skateshop/ui/components/field";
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
import {
  Sortable,
  SortableHandle,
  SortableItem,
} from "@skateshop/ui/components/sortable";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@skateshop/ui/components/tooltip";
import { cn } from "@skateshop/ui/lib/utils";
import { GripVerticalIcon, ImageUpIcon, Trash2Icon, XIcon } from "lucide-react";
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
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const focusTarget = useRef<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const restoreTriggerFocus = useRef(false);
  const wasUploading = useRef(false);
  const { uploads, isUploading } = useFileUploads(productId);
  const imageIds = optimisticImages.map((image) => image.id);
  const selected = selectedIds.filter((imageId) => imageIds.includes(imageId));
  const editing = optimisticImages.find((image) => image.id === editingId);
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
  const editButtonId = (imageId: string) => `${id}-${imageId}-edit`;

  useEffect(() => {
    if (wasUploading.current && !isUploading && restoreTriggerFocus.current) {
      restoreTriggerFocus.current = false;
      if (document.activeElement === document.body) {
        triggerRef.current?.focus();
      }
    }
    wasUploading.current = isUploading;
    const pending = focusTarget.current;
    if (!pending || !imageIds.includes(pending)) return;
    focusTarget.current = null;
    document.getElementById(editButtonId(pending))?.focus();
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

  function reorder(order: string[]) {
    setError("");
    startTransition(async () => {
      setOptimisticImages((current) =>
        order.flatMap((imageId) =>
          current.filter((image) => image.id === imageId),
        ),
      );
      const isSaved = await attempt(() =>
        reorderProductImagesAction(storeSlug, productId, order),
      );
      if (!isSaved) {
        setError("The images changed. Reload the page and try again.");
      }
    });
  }

  function remove(removedIds: string[]) {
    if (removedIds.length === 0) return;
    const kept = optimisticImages.filter(
      (image) => !removedIds.includes(image.id),
    );
    const firstIndex = optimisticImages.findIndex((image) =>
      removedIds.includes(image.id),
    );
    const next = kept[Math.min(firstIndex, kept.length - 1)];

    setError("");
    setSelectedIds([]);
    if (next) focusTarget.current = next.id;
    else triggerRef.current?.focus();
    startTransition(async () => {
      setOptimisticImages(kept);
      const results = await Promise.all(
        removedIds.map((imageId) =>
          attempt(() =>
            removeProductImageAction(storeSlug, productId, imageId),
          ),
        ),
      );
      if (results.every(Boolean)) {
        setStatus(
          removedIds.length === 1
            ? "Image removed."
            : `${removedIds.length} images removed.`,
        );
      } else {
        setError("Some images couldn't be removed. Reload the page.");
      }
    });
  }

  function saveAlt(imageId: string, alt: string) {
    startTransition(async () => {
      setError("");
      setOptimisticImages((current) =>
        current.map((image) =>
          image.id === imageId ? { ...image, alt: alt.trim() || null } : image,
        ),
      );
      const isSaved = await attempt(() =>
        setProductImageAltAction(storeSlug, productId, imageId, alt),
      );
      if (isSaved) setStatus("Alt text saved.");
      else setError("The alt text couldn't be saved.");
    });
  }

  const label = (imageId: string) => `Image ${imageIds.indexOf(imageId) + 1}`;

  return (
    <section aria-labelledby={`${id}-heading`} className="flex flex-col gap-3">
      <div className="flex h-7.5 items-center justify-between gap-3 border-b border-border">
        <h2
          id={`${id}-heading`}
          className="text-[0.8125rem] font-medium text-foreground"
        >
          Media
        </h2>
        <p className="text-xs text-muted-foreground tabular-nums">
          {optimisticImages.length} of {maxImages}
          <span className="max-sm:hidden"> · drag to reorder</span>
        </p>
      </div>

      {selected.length > 0 && (
        <div className="flex h-7.5 items-center gap-2 text-[0.8125rem]">
          <p className="me-auto font-medium text-foreground">
            {selected.length} selected
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              const [first] = selected;
              setSelectedIds([]);
              if (first) document.getElementById(editButtonId(first))?.focus();
            }}
          >
            Clear
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-destructive"
            onClick={() => remove(selected)}
          >
            <Trash2Icon aria-hidden="true" />
            Remove {selected.length}
          </Button>
        </div>
      )}

      {optimisticImages.length > 0 && (
        <Sortable
          aria-label="Product images"
          aria-busy={isPending || undefined}
          orientation="grid"
          value={imageIds}
          onValueChange={reorder}
          getItemLabel={label}
          className="grid grid-cols-3 gap-2 sm:grid-cols-5"
        >
          {({ order }) =>
            order.map((imageId, index) => {
              const image = optimisticImages.find(
                (item) => item.id === imageId,
              );
              if (!image) return null;
              const name = `image ${imageIds.indexOf(imageId) + 1}`;
              const isSelected = selected.includes(image.id);
              return (
                <SortableItem
                  key={image.id}
                  value={image.id}
                  className={cn(
                    "group/tile relative aspect-square overflow-hidden rounded-lg bg-muted select-none after:pointer-events-none after:absolute after:inset-0 after:rounded-lg after:ring-1 after:ring-border after:outline-transparent after:ring-inset has-[>button:focus-visible]:after:ring-3 has-[>button:focus-visible]:after:ring-ring has-[>button:focus-visible]:after:ring-offset-2 has-[>button:focus-visible]:after:ring-offset-background has-[>button:focus-visible]:after:outline-2 has-[>button:focus-visible]:after:-outline-offset-2 data-dragging:z-10 data-dragging:[translate:var(--drag-x,0)_var(--drag-y,0)] data-dragging:shadow-lg data-moving:after:ring-2 data-moving:after:ring-ring",
                    isSelected && "after:ring-2 after:ring-foreground",
                  )}
                >
                  <button
                    id={editButtonId(image.id)}
                    type="button"
                    aria-label={`Edit ${name}${index === 0 ? ", main image" : ""}${image.alt ? "" : ", no alt text"}`}
                    className="absolute inset-0 cursor-pointer rounded-lg outline-none"
                    onClick={() => setEditingId(image.id)}
                  >
                    <Image
                      src={image.url}
                      alt=""
                      fill
                      draggable={false}
                      loading={index < 5 ? "eager" : undefined}
                      sizes="(min-width: 640px) 160px, 33vw"
                      className="object-cover"
                    />
                  </button>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none absolute inset-s-1.5 bottom-1.5 rounded-full px-1.5 text-[0.6875rem] leading-4.5 font-medium",
                      image.alt
                        ? "bg-black/60 text-white"
                        : "bg-background text-amber-800 dark:text-warning",
                    )}
                  >
                    {image.alt ? "ALT" : "No alt"}
                  </span>
                  {index === 0 ? (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-e-1.5 bottom-1.5 rounded-full bg-black/60 px-1.5 text-[0.6875rem] leading-4.5 font-medium text-white"
                    >
                      Main
                    </span>
                  ) : null}
                  <Checkbox
                    aria-label={`Select ${name}`}
                    checked={isSelected}
                    onCheckedChange={(checked) =>
                      setSelectedIds((current) =>
                        checked
                          ? [...current, image.id]
                          : current.filter((item) => item !== image.id),
                      )
                    }
                    className={cn(
                      "absolute inset-s-1.5 top-1.5 bg-background opacity-0 transition-opacity group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 data-checked:opacity-100",
                      selected.length > 0 && "opacity-100",
                    )}
                  />
                  <Tooltip type="label">
                    <TooltipTrigger
                      render={
                        <SortableHandle
                          value={image.id}
                          className="absolute inset-e-1.5 top-1.5 flex size-7 cursor-grab items-center justify-center rounded-md bg-background/90 text-muted-foreground opacity-0 transition-opacity outline-none group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50 data-moving:opacity-100 pointer-coarse:opacity-100"
                        />
                      }
                    >
                      <GripVerticalIcon aria-hidden="true" className="size-4" />
                    </TooltipTrigger>
                    <TooltipContent className="group-data-dragging/tile:hidden">
                      Reorder {name}
                    </TooltipContent>
                  </Tooltip>
                </SortableItem>
              );
            })
          }
        </Sortable>
      )}

      {remaining > 0 || pendingFiles.length > 0 ? (
        <FileInput
          multiple
          className="flex flex-col gap-2"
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
            className="grid grid-cols-3 gap-2 empty:hidden sm:grid-cols-5"
          >
            <FileInputItem className="flex flex-col gap-1.5 outline-none focus-visible:ring-3 focus-visible:ring-ring">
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
                        <FileInputItemRemove className="absolute inset-e-1.5 top-1.5 flex size-7 items-center justify-center rounded-md bg-background/90 text-foreground transition-colors hover:bg-background focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                          <XIcon aria-hidden="true" className="size-4" />
                        </FileInputItemRemove>
                      )}
                    </div>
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
            <FileInputDropzone className="flex-row flex-wrap gap-x-3 gap-y-1 rounded-lg px-4 py-3 text-[0.8125rem]">
              <ImageUpIcon
                aria-hidden="true"
                className="size-4 text-muted-foreground"
              />
              <span>Drop images here or</span>
              <FileInputTrigger
                className="h-8 gap-1 px-3 text-[0.8rem]"
                ref={triggerRef}
              >
                Choose images
              </FileInputTrigger>
              <span className="text-xs text-muted-foreground">
                JPEG, PNG, WebP or AVIF, up to 4 MB each. {remaining} left.
              </span>
            </FileInputDropzone>
          ) : null}
        </FileInput>
      ) : (
        <p className="text-[0.8125rem] text-muted-foreground">
          This product has the most images it can have. Remove one to add
          another.
        </p>
      )}

      {error && (
        <p role="alert" className="text-[0.8125rem] text-destructive">
          {error}
        </p>
      )}
      <p role="status" className="sr-only">
        {status}
      </p>

      <Dialog
        open={editing !== undefined}
        container={typeof document === "undefined" ? undefined : document.body}
        onOpenChange={(isOpen) => {
          if (!isOpen) setEditingId(null);
        }}
      >
        <DialogBackdrop />
        <DialogContent className="fixed inset-0 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md flex-col gap-4 overflow-y-auto rounded-xl bg-popover p-5 text-foreground shadow-edge-popover">
          {editing ? (
            <ImageEditor
              key={editing.id}
              image={editing}
              name={label(editing.id)}
              productName={productName}
              isMain={imageIds[0] === editing.id}
              onSave={(alt) => {
                if (alt.trim() !== (editing.alt ?? "")) {
                  saveAlt(editing.id, alt);
                }
                setEditingId(null);
              }}
              onRemove={() => {
                setEditingId(null);
                remove([editing.id]);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function ImageEditor({
  image,
  name,
  productName,
  isMain,
  onSave,
  onRemove,
}: {
  image: ProductImageItem;
  name: string;
  productName: string;
  isMain: boolean;
  onSave: (alt: string) => void;
  onRemove: () => void;
}) {
  const inputId = useId();
  const [alt, setAlt] = useState(image.alt ?? "");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <DialogTitle className="text-base leading-6 font-medium">
          {name}
        </DialogTitle>
        <DialogDescription className="text-[0.8125rem] leading-4.5 text-muted-foreground">
          {isMain
            ? "The main image, shown first in the store's product list."
            : "Alt text describes the photo for people who can't see it."}
        </DialogDescription>
      </div>
      <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-muted">
        <Image
          src={image.url}
          alt=""
          fill
          sizes="448px"
          className="object-cover"
        />
      </div>
      <Field>
        <FieldLabel htmlFor={inputId}>Alt text</FieldLabel>
        <Input
          id={inputId}
          value={alt}
          maxLength={maxImageAltLength}
          placeholder={
            isMain && productName
              ? productName
              : "Deck from above, showing the top graphic"
          }
          onChange={(event) => setAlt(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            onSave(alt);
          }}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="me-auto text-destructive"
          onClick={onRemove}
        >
          <Trash2Icon aria-hidden="true" />
          Remove image
        </Button>
        <DialogClose
          render={<Button type="button" variant="outline" size="sm" />}
        >
          Cancel
        </DialogClose>
        <Button type="button" size="sm" onClick={() => onSave(alt)}>
          Save
        </Button>
      </div>
    </div>
  );
}
