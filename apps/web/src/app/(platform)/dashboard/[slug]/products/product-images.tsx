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
  FileInputTrigger,
  type FileRejection,
} from "@skateshop/ui/components/file-input";
import { Input } from "@skateshop/ui/components/input";
import { Label } from "@skateshop/ui/components/label";
import { ArrowLeftIcon, ArrowRightIcon, ImageUpIcon } from "lucide-react";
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
  maxImageAltLength,
  maxProductImageBytes,
  productImageTypes,
} from "@/lib/product-images";
import { useUploadThing } from "@/lib/uploadthing";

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
  hasFailedUpload?: boolean;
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

export function useProductImageUpload(storeSlug: string, maxImages: number) {
  const [progress, setProgress] = useState<number | null>(null);
  const uploadError = useRef("");
  const { startUpload, isUploading } = useUploadThing("productImage", {
    onUploadProgress: setProgress,
    onUploadError: (error) => {
      const isOurs =
        error.code !== "INTERNAL_CLIENT_ERROR" &&
        !error.message.includes("UploadThing");
      uploadError.current =
        isOurs && error.message
          ? error.message
          : "The upload failed. Check your connection and try again.";
    },
  });

  async function upload(productId: string, files: File[]) {
    uploadError.current = "";
    setProgress(0);
    const uploaded = await startUpload(files, { storeSlug, productId });
    setProgress(null);
    if (!uploaded) {
      return {
        error:
          uploadError.current ||
          "The upload failed. Check your connection and try again.",
        addedCount: 0,
      };
    }

    const errors = uploaded.map((file) =>
      file.serverData ? file.serverData.error : "not-saved",
    );
    let error = "";
    if (errors.includes("too-many")) {
      error = `A product can have up to ${maxImages} images, so some weren't added.`;
    } else if (errors.includes("not-found")) {
      error = "This product changed or was removed. Reload the page.";
    } else if (errors.includes("not-saved")) {
      error = "Some images didn't finish saving. Try adding them again.";
    }
    const addedIds = uploaded.flatMap((file) =>
      file.serverData?.imageId ? [file.serverData.imageId] : [],
    );
    if (addedIds.length > 1) {
      // Each file takes the next position as its upload finishes, which can differ from the order picked.
      await attempt(() =>
        placeUploadedImagesAction(storeSlug, productId, addedIds),
      );
    }
    return { error, addedCount: addedIds.length };
  }

  return { upload, isUploading, progress };
}

export function ProductImages({
  storeSlug,
  productId,
  productName,
  maxImages,
  images,
  hasFailedUpload = false,
}: ProductImagesProps) {
  const router = useRouter();
  const id = useId();
  const [optimisticImages, setOptimisticImages] = useOptimistic(images);
  const [, startTransition] = useTransition();
  const [status, setStatus] = useState("");
  const [error, setError] = useState(
    hasFailedUpload
      ? "Some images didn't upload with the new product. Add them again."
      : "",
  );
  const focusTarget = useRef<FocusTarget | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const restoreTriggerFocus = useRef(false);
  const wasUploading = useRef(false);
  const {
    upload: uploadImages,
    isUploading,
    progress,
  } = useProductImageUpload(storeSlug, maxImages);

  useEffect(() => {
    if (hasFailedUpload) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [hasFailedUpload]);

  const remaining = maxImages - optimisticImages.length;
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
    const result = await uploadImages(productId, files);
    if (result.error) setError(result.error);
    if (result.addedCount > 0) {
      setStatus(
        result.addedCount === 1
          ? "Image added."
          : `${result.addedCount} images added.`,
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

      {remaining > 0 ? (
        <FileInput
          multiple
          value={[]}
          accept={[...productImageTypes]}
          maxSize={maxProductImageBytes}
          maxFiles={remaining}
          disabled={isUploading}
          announcement={() => null}
          onValueChange={(files) => void upload(files)}
          onReject={(rejected) => setError(describeRejectedImages(rejected))}
        >
          <FileInputDropzone>
            <ImageUpIcon
              aria-hidden="true"
              className="size-6 text-muted-foreground"
            />
            <p>
              {!isUploading
                ? "Drop images here."
                : progress === 100
                  ? "Saving images…"
                  : `Uploading… ${progress ?? 0}%`}
            </p>
            <FileInputTrigger ref={triggerRef}>Choose images</FileInputTrigger>
            <p className="text-muted-foreground">
              JPEG, PNG, WebP or AVIF, up to 4 MB each.{" "}
              <span className="whitespace-nowrap">
                {remaining} of {maxImages} left.
              </span>
            </p>
          </FileInputDropzone>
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
