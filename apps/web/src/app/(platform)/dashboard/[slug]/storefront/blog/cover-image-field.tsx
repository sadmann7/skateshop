"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  FileInput,
  FileInputList,
  FileInputTrigger,
  type FileRejection,
} from "@skateshop/ui/components/file-input";
import { ImageIcon } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { FileUploadRow } from "@/components/file-upload-status";
import { maxStoreCoverBytes, storeCoverTypes } from "@/lib/store-branding";
import { uploadFiles } from "@/lib/uploadthing";
import {
  cancelFileUpload,
  isFileUploadSettling,
  startFileUpload,
  useFileUploads,
} from "@/lib/use-file-uploads";

const rejectionMessages: Record<string, string> = {
  "file-type": "isn't a JPEG, PNG, WebP or AVIF image",
  "file-too-large": "is larger than 4 MB",
  "too-many-files": "only one image can be uploaded at a time",
};

function describeRejected(rejected: FileRejection[]) {
  return rejected
    .map(
      ({ file, reasons }) =>
        `${file.name} ${rejectionMessages[reasons[0] ?? ""] ?? "can't be uploaded"}.`,
    )
    .join(" ");
}

export interface UploadedCover {
  url: string;
  key: string;
  proof: string;
}

interface CoverImageFieldProps {
  id: string;
  storeSlug: string;
  uploadScope: string;
  imageUrl: string | null;
  error?: string;
  onUploaded: (cover: UploadedCover) => void;
  onRemove: () => void;
}

export function CoverImageField({
  id,
  storeSlug,
  uploadScope,
  imageUrl,
  error,
  onUploaded,
  onRemove,
}: CoverImageFieldProps) {
  const [uploadError, setUploadError] = useState("");
  const scope = `${storeSlug}:post-cover:${uploadScope}`;
  const { uploads, isUploading } = useFileUploads(scope);

  async function uploadImage(file: File) {
    setUploadError("");
    const uploaded = await startFileUpload(
      scope,
      file,
      async ({ signal, onProgress }) => {
        const [result] = await uploadFiles("sectionImage", {
          files: [file],
          input: { storeSlug },
          signal,
          onUploadProgress: ({ progress }) => onProgress(progress),
        });
        const data = result?.serverData;
        if (data?.url && data.key && data.proof) {
          return { value: { url: data.url, key: data.key, proof: data.proof } };
        }
        return { error: "The image didn't finish saving. Try again." };
      },
      "The image upload failed. Check your connection and try again.",
    );
    if (uploaded) onUploaded(uploaded);
  }

  const message = uploadError || error;

  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-label`} className="text-[13px]/5 font-medium">
        Cover image
      </span>
      <FileInput
        value={[...uploads.keys()]}
        accept={[...storeCoverTypes]}
        maxSize={maxStoreCoverBytes}
        maxFiles={1}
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
          for (const file of details.removed) cancelFileUpload(scope, file);
          const [file] = details.added;
          if (file) void uploadImage(file);
        }}
        onReject={(rejected) => setUploadError(describeRejected(rejected))}
        className="flex flex-col gap-2"
      >
        <div className="flex items-center gap-3">
          <div className="relative flex aspect-video w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary shadow-[0_0_0_1px_var(--border)]">
            {imageUrl ? (
              <Image
                src={imageUrl}
                alt=""
                fill
                sizes="128px"
                className="object-cover"
              />
            ) : (
              <ImageIcon
                aria-hidden="true"
                className="size-5 text-muted-foreground"
              />
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <FileInputTrigger
                id={id}
                aria-describedby={`${id}-hint`}
                disabled={isUploading}
                className="h-7 rounded-md px-3 text-[13px]/7 font-medium"
              >
                {imageUrl ? "Replace image" : "Upload image"}
              </FileInputTrigger>
              {imageUrl ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isUploading}
                  onClick={onRemove}
                  className="h-7 rounded-md px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  Remove<span className="sr-only"> cover image</span>
                </Button>
              ) : null}
            </div>
            <p id={`${id}-hint`} className="text-xs/4 text-muted-foreground">
              Shown at 16:9 on the blog and when the post is shared.
            </p>
          </div>
        </div>
        <FileInputList aria-label="Cover image upload" className="empty:hidden">
          <FileUploadRow
            uploads={uploads}
            onRetry={(file) => void uploadImage(file)}
          />
        </FileInputList>
        {message ? (
          <p role="alert" className="text-xs/4 text-destructive">
            {message}
          </p>
        ) : null}
      </FileInput>
    </div>
  );
}
