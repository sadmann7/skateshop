"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  FileInput,
  FileInputList,
  FileInputTrigger,
  type FileRejection,
} from "@skateshop/ui/components/file-input";
import { ArrowUpRightIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { FileUploadRow } from "@/components/file-upload-status";
import {
  defaultStoreAccent,
  defaultStoreAccentForeground,
  getStoreBrandInitial,
  maxStoreLogoBytes,
  resolveAccentContrast,
  storeLogoTypes,
} from "@/lib/store-branding";
import { uploadFiles } from "@/lib/uploadthing";
import {
  cancelFileUpload,
  isFileUploadSettling,
  startFileUpload,
  useFileUploads,
} from "@/lib/use-file-uploads";

import { removeStoreLogoAction } from "./appearance-actions";

export interface StoreAppearanceData {
  slug: string;
  name: string;
  logo: string | null;
  accentColor: string | null;
}

interface StoreAppearanceFormProps {
  store: StoreAppearanceData;
  displayHost: string;
  storeUrl: string;
}

const logoRejectionMessages: Record<string, string> = {
  "file-type": "isn't a PNG or JPEG image",
  "file-too-large": "is larger than 2 MB",
  "too-many-files": "only one logo can be uploaded at a time",
};

async function attempt<T>(action: () => Promise<T>) {
  try {
    return await action();
  } catch {
    return null;
  }
}

function describeRejected(
  rejected: FileRejection[],
  messages: Record<string, string>,
) {
  return rejected
    .map(
      ({ file, reasons }) =>
        `${file.name} ${messages[reasons[0] ?? ""] ?? "can't be uploaded"}.`,
    )
    .join(" ");
}

export function StoreAppearanceForm({
  store,
  displayHost,
  storeUrl,
}: StoreAppearanceFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [logo, setLogo] = useState<string | null>(store.logo);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const logoScope = `${store.slug}:logo`;
  const { uploads: logoUploads, isUploading: isUploadingLogo } =
    useFileUploads(logoScope);

  const savedContrast = store.accentColor
    ? resolveAccentContrast(store.accentColor)
    : null;
  const previewAccent = savedContrast?.isAccessible
    ? savedContrast.hex
    : defaultStoreAccent;
  const previewInk = savedContrast?.isAccessible
    ? savedContrast.foreground
    : defaultStoreAccentForeground;
  const initial = getStoreBrandInitial(store);

  async function uploadLogo(file: File) {
    setError("");
    setStatus("");
    const url = await startFileUpload(
      logoScope,
      file,
      async ({ signal, onProgress }) => {
        const [uploaded] = await uploadFiles("storeLogo", {
          files: [file],
          input: { storeSlug: store.slug },
          signal,
          onUploadProgress: ({ progress }) => onProgress(progress),
        });
        const saved = uploaded?.serverData;
        if (saved?.url) return { value: saved.url };
        return {
          error:
            saved?.error === "not-found"
              ? "This store changed or was removed. Reload the page."
              : "The logo didn't finish saving. Try again.",
        };
      },
      "The logo upload failed. Check your connection and try again.",
    );
    if (url) {
      setLogo(url);
      setStatus("Logo updated.");
    }
    router.refresh();
  }

  function onRemoveLogo() {
    setError("");
    setStatus("");
    startTransition(async () => {
      const removed = await attempt(() => removeStoreLogoAction(store.slug));
      if (!removed) {
        setError(
          "The logo couldn't be removed. Reload the page and try again.",
        );
        return;
      }
      setLogo(null);
      setStatus("Logo removed.");
      router.refresh();
    });
  }

  return (
    <section className="divide-y divide-border overflow-clip rounded-xl border border-border bg-card">
      <div className="px-5 py-4">
        <h2 className="text-sm leading-4.5 font-medium text-foreground">
          Appearance
        </h2>
        <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
          Shown on {displayHost}.
        </p>
      </div>

      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">Logo</span>
          <p className="text-[13px] text-muted-foreground">
            Square PNG or JPEG, up to 2 MB. Without one, the store&apos;s
            initial is used.
          </p>
        </div>
        <FileInput
          value={[...logoUploads.keys()]}
          accept={[...storeLogoTypes]}
          maxSize={maxStoreLogoBytes}
          maxFiles={1}
          disabled={isPending}
          announcement={() => null}
          onValueChange={(_, details) => {
            if (
              details.removed.some((file) =>
                isFileUploadSettling(logoUploads.get(file)),
              )
            ) {
              details.cancel();
              return;
            }
            for (const file of details.removed) {
              cancelFileUpload(logoScope, file);
            }
            const [file] = details.added;
            if (file) void uploadLogo(file);
          }}
          onReject={(rejected) =>
            setError(describeRejected(rejected, logoRejectionMessages))
          }
          className="flex flex-col gap-2 sm:items-end"
        >
          <div className="flex items-center gap-3">
            {logo ? (
              <Image
                src={logo}
                alt={`${store.name} logo`}
                width={44}
                height={44}
                className="size-11 shrink-0 rounded-[10px] border bg-background object-cover"
              />
            ) : (
              <div
                aria-hidden="true"
                style={{ backgroundColor: previewAccent, color: previewInk }}
                className="flex size-11 shrink-0 items-center justify-center rounded-[10px] text-[22px] font-extrabold font-stretch-expanded"
              >
                {initial}
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <FileInputTrigger
                disabled={isUploadingLogo}
                className="h-8 rounded-lg px-3 text-[13px] font-medium"
              >
                {logo ? (
                  <>
                    Replace<span className="sr-only"> logo</span>
                  </>
                ) : (
                  <>
                    Upload<span className="sr-only"> logo</span>
                  </>
                )}
              </FileInputTrigger>
              {logo ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isPending || isUploadingLogo}
                  onClick={onRemoveLogo}
                  className="h-8 rounded-lg px-2.5 text-[13px]"
                >
                  Remove<span className="sr-only"> logo</span>
                </Button>
              ) : null}
            </div>
          </div>
          <FileInputList
            aria-label="Logo upload"
            className="w-full empty:hidden sm:w-72"
          >
            <FileUploadRow
              uploads={logoUploads}
              onRetry={(file) => void uploadLogo(file)}
            />
          </FileInputList>
        </FileInput>
      </div>

      <div className="flex flex-col gap-0.5 p-5">
        <span className="text-sm font-medium">Accent</span>
        <p className="text-[13px] text-muted-foreground">
          Set with the store’s style in{" "}
          <Link
            href={`/dashboard/${store.slug}/storefront`}
            className="rounded-sm text-foreground underline underline-offset-3 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            Storefront
          </Link>
          .
        </p>
      </div>

      <div className="flex flex-col gap-0.5 p-5">
        <span className="text-sm font-medium">Cover</span>
        <p className="text-[13px] text-muted-foreground">
          Set on the cover section in{" "}
          <Link
            href={`/dashboard/${store.slug}/storefront/home`}
            className="rounded-sm text-foreground underline underline-offset-3 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            Home page
          </Link>
          .
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-xl bg-card px-5 py-4">
        <div className="min-w-0 text-[13px]">
          {error ? (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          ) : status ? (
            <p role="status" className="text-success">
              {status}
            </p>
          ) : null}
        </div>
        <div className="ms-auto flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 rounded-lg px-3 text-[13px]"
            render={<a href={storeUrl} target="_blank" rel="noreferrer" />}
          >
            View store
            <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
          </Button>
        </div>
      </div>
    </section>
  );
}
