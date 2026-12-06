"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  FileInput,
  FileInputDropzone,
  FileInputTrigger,
} from "@skateshop/ui/components/file-input";
import { Input } from "@skateshop/ui/components/input";
import { Label } from "@skateshop/ui/components/label";
import {
  RadioGroup,
  RadioGroupItem,
} from "@skateshop/ui/components/radio-group";
import { cn } from "@skateshop/ui/lib/utils";
import { ArrowUpRightIcon, ImageUpIcon } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { getLanguageName } from "@/lib/format";
import { getDirection, type Locale } from "@/lib/locales";
import {
  defaultStoreAccent,
  defaultStoreAccentForeground,
  getStoreBrandInitial,
  maxCoverHeadlineLength,
  maxCoverTaglineLength,
  maxStoreCoverBytes,
  maxStoreLogoBytes,
  normalizeHexColor,
  resolveAccentContrast,
  storeAccentPresets,
  storeCoverTypes,
  storeLogoTypes,
} from "@/lib/store-branding";
import { useUploadThing } from "@/lib/uploadthing";

import {
  removeStoreCoverAction,
  removeStoreLogoAction,
  saveStoreAppearanceAction,
} from "./appearance-actions";

export interface StoreAppearanceData {
  slug: string;
  name: string;
  description: string | null;
  defaultLocale: Locale;
  locales: Locale[];
  logo: string | null;
  accentColor: string | null;
  coverImage: string | null;
  coverHeadline: Record<string, string> | null;
  coverTagline: Record<string, string> | null;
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

const coverRejectionMessages: Record<string, string> = {
  "file-type": "isn't a JPEG, PNG, WebP or AVIF image",
  "file-too-large": "is larger than 4 MB",
  "too-many-files": "only one cover photo can be uploaded at a time",
};

async function attempt<T>(action: () => Promise<T>) {
  try {
    return await action();
  } catch {
    return null;
  }
}

function getLocaleTitle(locale: Locale) {
  const name = getLanguageName(locale) ?? locale;
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}

export function StoreAppearanceForm({
  store,
  displayHost,
  storeUrl,
}: StoreAppearanceFormProps) {
  const router = useRouter();
  const id = useId();
  const [isPending, startTransition] = useTransition();

  const [logo, setLogo] = useState<string | null>(store.logo);
  const [coverImage, setCoverImage] = useState<string | null>(store.coverImage);
  const [coverMode, setCoverMode] = useState<"accent" | "photo">(
    store.coverImage ? "photo" : "accent",
  );
  const [hexInput, setHexInput] = useState(store.accentColor ?? "");
  const [chosenLocale, setChosenLocale] = useState<Locale>(store.defaultLocale);
  const activeLocale = store.locales.includes(chosenLocale)
    ? chosenLocale
    : store.defaultLocale;
  const [headlines, setHeadlines] = useState<Record<string, string>>(
    store.coverHeadline ?? {},
  );
  const [taglines, setTaglines] = useState<Record<string, string>>(
    store.coverTagline ?? {},
  );

  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [logoProgress, setLogoProgress] = useState<number | null>(null);
  const [coverProgress, setCoverProgress] = useState<number | null>(null);

  const { startUpload: startLogoUpload, isUploading: isUploadingLogo } =
    useUploadThing("storeLogo", {
      onUploadProgress: setLogoProgress,
      onUploadError: (uploadError) => {
        const isOurs =
          uploadError.code !== "INTERNAL_CLIENT_ERROR" &&
          !uploadError.message.includes("UploadThing");
        setError(
          isOurs && uploadError.message
            ? uploadError.message
            : "The logo upload failed. Check your connection and try again.",
        );
      },
    });

  const { startUpload: startCoverUpload, isUploading: isUploadingCover } =
    useUploadThing("storeCover", {
      onUploadProgress: setCoverProgress,
      onUploadError: (uploadError) => {
        const isOurs =
          uploadError.code !== "INTERNAL_CLIENT_ERROR" &&
          !uploadError.message.includes("UploadThing");
        setError(
          isOurs && uploadError.message
            ? uploadError.message
            : "The cover upload failed. Check your connection and try again.",
        );
      },
    });

  const trimmedHex = hexInput.trim();
  const isDefaultAccent = trimmedHex === "";
  const contrast = isDefaultAccent ? null : resolveAccentContrast(trimmedHex);
  const isAccentValid = isDefaultAccent || Boolean(contrast?.isAccessible);
  const selectedPreset =
    storeAccentPresets.find((preset) => preset.hex === contrast?.hex)?.hex ??
    null;
  const previewAccent = isDefaultAccent
    ? defaultStoreAccent
    : contrast?.isAccessible
      ? contrast.hex
      : (store.accentColor ?? defaultStoreAccent);
  const previewInk = isDefaultAccent
    ? defaultStoreAccentForeground
    : contrast?.isAccessible
      ? contrast.foreground
      : (resolveAccentContrast(store.accentColor ?? "")?.foreground ??
        defaultStoreAccentForeground);
  const initial = getStoreBrandInitial(store);

  const savedAccent = store.accentColor ?? "";
  const normalizedCurrent = isDefaultAccent
    ? ""
    : (normalizeHexColor(trimmedHex) ?? trimmedHex);
  const hasHeadlineDiff = store.locales.some(
    (locale) =>
      (headlines[locale]?.trim() ?? "") !==
      (store.coverHeadline?.[locale]?.trim() ?? ""),
  );
  const hasTaglineDiff = store.locales.some(
    (locale) =>
      (taglines[locale]?.trim() ?? "") !==
      (store.coverTagline?.[locale]?.trim() ?? ""),
  );
  const hasCoverModeDiff = coverMode === "accent" && Boolean(coverImage);
  const hasUnsavedChanges =
    normalizedCurrent !== savedAccent ||
    hasHeadlineDiff ||
    hasTaglineDiff ||
    hasCoverModeDiff;

  async function uploadLogo(files: File[]) {
    const file = files[0];
    if (!file) return;
    setError("");
    setStatus("");
    setLogoProgress(0);
    const uploaded = await startLogoUpload([file], { storeSlug: store.slug });
    setLogoProgress(null);
    if (!uploaded) {
      router.refresh();
      return;
    }

    const saved = uploaded[0]?.serverData;
    if (!saved || saved.error || !saved.url) {
      setError(
        saved?.error === "not-found"
          ? "This store changed or was removed. Reload the page."
          : "The logo didn't finish saving. Try uploading it again.",
      );
      router.refresh();
      return;
    }

    setLogo(saved.url);
    setStatus("Logo updated.");
    router.refresh();
  }

  async function uploadCover(files: File[]) {
    const file = files[0];
    if (!file) return;
    setError("");
    setStatus("");
    setCoverProgress(0);
    const uploaded = await startCoverUpload([file], { storeSlug: store.slug });
    setCoverProgress(null);
    if (!uploaded) {
      router.refresh();
      return;
    }

    const saved = uploaded[0]?.serverData;
    if (!saved || saved.error || !saved.url) {
      setError(
        saved?.error === "not-found"
          ? "This store changed or was removed. Reload the page."
          : "The cover photo didn't finish saving. Try uploading it again.",
      );
      router.refresh();
      return;
    }

    setCoverImage(saved.url);
    setCoverMode("photo");
    setStatus("Cover photo uploaded.");
    router.refresh();
  }

  function handleRemoveLogo() {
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

  function handleRemoveCover() {
    setError("");
    setStatus("");
    startTransition(async () => {
      const removed = await attempt(() => removeStoreCoverAction(store.slug));
      if (!removed) {
        setError(
          "The cover photo couldn't be removed. Reload the page and try again.",
        );
        return;
      }
      setCoverImage(null);
      setCoverMode("accent");
      setStatus("Cover photo removed.");
      router.refresh();
    });
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setStatus("");

    if (!isDefaultAccent && !contrast) {
      setError("Enter a 6-digit hex color such as #FFC800.");
      return;
    }
    if (contrast && !contrast.isAccessible) {
      setError(
        contrast.suggestion
          ? `That color fails 4.5:1 contrast. Try ${contrast.suggestion}.`
          : "Choose an accent color with at least 4.5:1 contrast.",
      );
      return;
    }

    startTransition(async () => {
      const result = await attempt(() =>
        saveStoreAppearanceAction(store.slug, {
          accentColor: contrast ? contrast.hex : null,
          coverMode,
          coverHeadline: headlines,
          coverTagline: taglines,
        }),
      );
      if (!result) {
        setError("Changes couldn't be saved. Reload the page and try again.");
        return;
      }
      if (result.error) {
        setError(result.error);
        return;
      }
      if (coverMode === "accent") setCoverImage(null);
      setHexInput(contrast ? contrast.hex : "");
      setStatus("Appearance saved.");
      router.refresh();
    });
  }

  const activeDir = getDirection(activeLocale);
  const activeLanguageLabel = getLocaleTitle(activeLocale);

  return (
    <form
      onSubmit={handleSubmit}
      className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="px-5 py-4">
        <h2 className="text-sm leading-[1.125rem] font-semibold text-foreground">
          Appearance
        </h2>
        <p className="mt-0.5 text-[0.8125rem] leading-[1.125rem] text-muted-foreground">
          Shown on {displayHost}.
        </p>
      </div>

      <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">Logo</span>
          <p className="text-[13px] text-muted-foreground">
            Square PNG or JPEG, up to 2 MB. Without one, the store&apos;s
            initial is used.
          </p>
        </div>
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
            <FileInput
              value={[]}
              accept={[...storeLogoTypes]}
              maxSize={maxStoreLogoBytes}
              maxFiles={1}
              disabled={isUploadingLogo || isPending}
              announcement={() => null}
              onValueChange={(files) => void uploadLogo(files)}
              onReject={(rejected) => {
                setError(
                  rejected
                    .map(
                      ({ file, reasons }) =>
                        `${file.name} ${logoRejectionMessages[reasons[0] ?? ""] ?? "can't be uploaded"}.`,
                    )
                    .join(" "),
                );
              }}
            >
              <FileInputTrigger className="h-8 rounded-lg px-3 text-[13px] font-medium">
                {isUploadingLogo ? (
                  logoProgress === 100 ? (
                    "Saving…"
                  ) : (
                    `Uploading… ${logoProgress ?? 0}%`
                  )
                ) : logo ? (
                  <>
                    Replace<span className="sr-only"> logo</span>
                  </>
                ) : (
                  <>
                    Upload<span className="sr-only"> logo</span>
                  </>
                )}
              </FileInputTrigger>
            </FileInput>
            {logo ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isPending || isUploadingLogo}
                onClick={handleRemoveLogo}
                className="h-8 rounded-lg px-2.5 text-[13px]"
              >
                Remove<span className="sr-only"> logo</span>
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3.5 px-5 py-5 sm:px-6">
        <div className="flex flex-col gap-0.5">
          <span id={`${id}-accent-label`} className="text-sm font-medium">
            Accent
          </span>
          <p className="text-[13px] text-muted-foreground">
            Buttons, cover and badges. Text on it switches to black or white for
            contrast.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <RadioGroup
            aria-labelledby={`${id}-accent-label`}
            value={selectedPreset}
            onValueChange={(value) => {
              if (!value) return;
              setHexInput(value);
              setError("");
              setStatus("");
            }}
            className="flex w-auto flex-wrap items-center gap-2.5"
          >
            {storeAccentPresets.map((preset) => (
              <label
                key={preset.hex}
                style={{ backgroundColor: preset.hex }}
                className="relative flex size-8 cursor-pointer items-center justify-center rounded-full border border-foreground/15 transition-shadow has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 has-[[data-checked]]:shadow-[0_0_0_2px_var(--card),0_0_0_4px_var(--foreground)]"
              >
                <RadioGroupItem
                  value={preset.hex}
                  aria-label={`${preset.label} ${preset.hex}`}
                  className="absolute inset-0 aspect-auto size-auto border-0 opacity-0 after:hidden"
                />
              </label>
            ))}
          </RadioGroup>

          <Input
            id={`${id}-accent-hex`}
            aria-label="Accent hex color"
            value={hexInput}
            placeholder="#FFC800"
            maxLength={7}
            spellCheck={false}
            autoCapitalize="characters"
            onChange={(event) => {
              setHexInput(event.target.value);
              setError("");
              setStatus("");
            }}
            className="ms-0.5 h-8 w-[108px] rounded-lg font-mono text-[13px] uppercase"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
          {isDefaultAccent ? (
            <span className="text-muted-foreground">
              Default neutral ink. Pick a swatch or enter a hex color to brand
              the store.
            </span>
          ) : contrast?.isAccessible ? (
            <>
              <span className="inline-flex h-[22px] items-center rounded-md bg-success/15 px-2 text-xs font-medium text-success tabular-nums">
                AA {contrast.ratio.toFixed(1)}:1
              </span>
              <span className="text-muted-foreground">
                {contrast.tone === "dark"
                  ? "Black text on this accent"
                  : "White text on this accent"}
              </span>
            </>
          ) : contrast ? (
            <>
              <span className="inline-flex h-[22px] items-center rounded-md bg-destructive/15 px-2 text-xs font-medium text-destructive tabular-nums">
                {contrast.ratio.toFixed(1)}:1
              </span>
              <span className="text-muted-foreground">
                Fails 4.5:1 with black and white text.
              </span>
              {contrast.suggestion ? (
                <button
                  type="button"
                  onClick={() => {
                    setHexInput(contrast.suggestion!);
                    setError("");
                  }}
                  className="rounded-md border px-2 py-0.5 font-mono text-xs font-medium transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  Use {contrast.suggestion}
                </button>
              ) : null}
            </>
          ) : (
            <span className="text-destructive">
              Enter a 6-digit hex color such as #FFC800.
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-4 px-5 py-5 sm:px-6">
        <div className="flex flex-col gap-0.5">
          <span id={`${id}-cover-label`} className="text-sm font-medium">
            Cover
          </span>
          <p className="text-[13px] text-muted-foreground">
            Use the accent, or upload a photo. Headline and tagline per
            language.
          </p>
        </div>

        <RadioGroup
          aria-labelledby={`${id}-cover-label`}
          value={coverMode}
          onValueChange={(value) => {
            if (value === "accent" || value === "photo") {
              setCoverMode(value);
              setError("");
              setStatus("");
            }
          }}
          className="flex w-auto items-center gap-2"
        >
          {(
            [
              { value: "accent", label: "Accent" },
              { value: "photo", label: "Photo" },
            ] as const
          ).map((option) => (
            <label
              key={option.value}
              className="relative inline-flex h-8 cursor-pointer items-center rounded-lg border px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 has-[[data-checked]]:border-2 has-[[data-checked]]:border-foreground has-[[data-checked]]:bg-muted/60 has-[[data-checked]]:text-foreground"
            >
              <RadioGroupItem
                value={option.value}
                className="absolute inset-0 aspect-auto size-auto border-0 opacity-0 after:hidden"
              />
              {option.label}
            </label>
          ))}
        </RadioGroup>

        {coverMode === "photo" ? (
          <div className="flex flex-col gap-3">
            {coverImage ? (
              <div className="relative flex h-36 items-end overflow-hidden rounded-xl border bg-muted p-4">
                <Image
                  src={coverImage}
                  alt={`${store.name} cover`}
                  fill
                  sizes="(min-width: 640px) 600px, 100vw"
                  className="object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-black/15"
                />
                <div className="relative flex w-full items-end justify-between gap-3">
                  <span
                    dir={activeDir}
                    className="truncate text-lg font-extrabold tracking-tight text-white"
                  >
                    {headlines[activeLocale]?.trim() || store.name}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <FileInput
                      value={[]}
                      accept={[...storeCoverTypes]}
                      maxSize={maxStoreCoverBytes}
                      maxFiles={1}
                      disabled={isUploadingCover || isPending}
                      announcement={() => null}
                      onValueChange={(files) => void uploadCover(files)}
                      onReject={(rejected) => {
                        setError(
                          rejected
                            .map(
                              ({ file, reasons }) =>
                                `${file.name} ${coverRejectionMessages[reasons[0] ?? ""] ?? "can't be uploaded"}.`,
                            )
                            .join(" "),
                        );
                      }}
                    >
                      <FileInputTrigger className="h-7 rounded-md border-white/25 bg-black/55 px-2.5 text-xs text-white hover:bg-black/70">
                        {isUploadingCover ? (
                          "Uploading…"
                        ) : (
                          <>
                            Replace<span className="sr-only"> cover photo</span>
                          </>
                        )}
                      </FileInputTrigger>
                    </FileInput>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isPending || isUploadingCover}
                      onClick={handleRemoveCover}
                      className="h-7 rounded-md bg-black/55 px-2.5 text-xs text-white hover:bg-black/75 hover:text-white"
                    >
                      Remove<span className="sr-only"> cover photo</span>
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <FileInput
                value={[]}
                accept={[...storeCoverTypes]}
                maxSize={maxStoreCoverBytes}
                maxFiles={1}
                disabled={isUploadingCover || isPending}
                announcement={() => null}
                onValueChange={(files) => void uploadCover(files)}
                onReject={(rejected) => {
                  setError(
                    rejected
                      .map(
                        ({ file, reasons }) =>
                          `${file.name} ${coverRejectionMessages[reasons[0] ?? ""] ?? "can't be uploaded"}.`,
                      )
                      .join(" "),
                  );
                }}
              >
                <FileInputDropzone className="py-5">
                  <ImageUpIcon
                    aria-hidden="true"
                    className="size-5 text-muted-foreground"
                  />
                  <p className="text-sm">
                    {!isUploadingCover
                      ? "Drop a cover photo here."
                      : coverProgress === 100
                        ? "Saving photo…"
                        : `Uploading… ${coverProgress ?? 0}%`}
                  </p>
                  <FileInputTrigger className="h-8 rounded-lg px-3 text-[13px]">
                    Choose photo
                  </FileInputTrigger>
                  <p className="text-xs text-muted-foreground">
                    JPEG, PNG, WebP or AVIF, up to 4 MB. A dark scrim keeps
                    white text readable.
                  </p>
                </FileInputDropzone>
              </FileInput>
            )}
          </div>
        ) : null}

        {store.locales.length > 1 ? (
          <RadioGroup
            aria-label="Cover copy language"
            value={activeLocale}
            onValueChange={(value) => {
              if (value && store.locales.includes(value as Locale)) {
                setChosenLocale(value as Locale);
              }
            }}
            className="flex w-auto flex-wrap items-center gap-1.5"
          >
            {store.locales.map((locale) => (
              <label
                key={locale}
                lang={locale}
                className={cn(
                  "relative inline-flex h-7 cursor-pointer items-center rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 has-[[data-checked]]:bg-muted has-[[data-checked]]:text-foreground",
                )}
              >
                <RadioGroupItem
                  value={locale}
                  className="absolute inset-0 aspect-auto size-auto border-0 opacity-0 after:hidden"
                />
                {getLocaleTitle(locale)}
              </label>
            ))}
          </RadioGroup>
        ) : null}

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-headline`} className="text-[13px]">
              Headline · {activeLanguageLabel}
            </Label>
            <Input
              id={`${id}-headline`}
              lang={activeLocale}
              dir={activeDir}
              value={headlines[activeLocale] ?? ""}
              maxLength={maxCoverHeadlineLength}
              placeholder={store.name}
              onChange={(event) => {
                const value = event.target.value;
                setHeadlines((current) => ({
                  ...current,
                  [activeLocale]: value,
                }));
                setStatus("");
              }}
              className="h-9 rounded-lg text-sm"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-tagline`} className="text-[13px]">
              Tagline · {activeLanguageLabel}
            </Label>
            <Input
              id={`${id}-tagline`}
              lang={activeLocale}
              dir={activeDir}
              value={taglines[activeLocale] ?? ""}
              maxLength={maxCoverTaglineLength}
              placeholder={
                store.description ??
                "Short line shown under the cover headline."
              }
              onChange={(event) => {
                const value = event.target.value;
                setTaglines((current) => ({
                  ...current,
                  [activeLocale]: value,
                }));
                setStatus("");
              }}
              className="h-9 rounded-lg text-sm"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
        <div className="min-w-0 text-[13px]">
          {error ? (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          ) : status ? (
            <p role="status" className="text-success">
              {status}
            </p>
          ) : hasUnsavedChanges ? (
            <p className="text-muted-foreground">
              Unsaved changes in Appearance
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
          <Button
            type="submit"
            size="sm"
            disabled={
              isPending || isUploadingLogo || isUploadingCover || !isAccentValid
            }
            className="h-8 rounded-lg px-4 text-[13px]"
          >
            {isPending ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
    </form>
  );
}
