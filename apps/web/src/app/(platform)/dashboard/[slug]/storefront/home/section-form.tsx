"use client";

import {
  maxAnnouncementTextLength,
  maxButtonLabelLength,
  maxCoverTaglineLength,
  maxFeaturedProducts,
  maxImageWithTextBodyLength,
  maxLatestPosts,
  maxRichTextBodyLength,
  maxRichTextHeadingLength,
  maxSectionHeadingLength,
  maxSectionLinkLength,
  normalizeSectionLink,
  type OwnerStoreSection,
  type SectionProductOption,
} from "@skateshop/db/sections";
import { Badge } from "@skateshop/ui/components/badge";
import { Button } from "@skateshop/ui/components/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@skateshop/ui/components/combobox";
import {
  FileInput,
  FileInputList,
  FileInputTrigger,
  type FileRejection,
} from "@skateshop/ui/components/file-input";
import { Input } from "@skateshop/ui/components/input";
import { Label } from "@skateshop/ui/components/label";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@skateshop/ui/components/segmented-control";
import {
  Sortable,
  SortableHandle,
  SortableItem,
} from "@skateshop/ui/components/sortable";
import {
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@skateshop/ui/components/tabs";
import { Textarea } from "@skateshop/ui/components/textarea";
import { GripVerticalIcon, ImageIcon, PackageIcon, XIcon } from "lucide-react";
import Image from "next/image";
import { useId, useState } from "react";

import { FileUploadRow } from "@/components/file-upload-status";
import { getDirection, type Locale } from "@/lib/locales";
import { maxStoreCoverBytes, storeCoverTypes } from "@/lib/store-branding";
import { uploadFiles } from "@/lib/uploadthing";
import {
  cancelFileUpload,
  isFileUploadSettling,
  startFileUpload,
  useFileUploads,
} from "@/lib/use-file-uploads";

import {
  getLocaleTitle,
  getLocaleValue,
  getMissingTranslationNote,
  isLocaleMissingPrimaryText,
} from "./section-meta";

const latestPostCounts = Array.from(
  { length: maxLatestPosts },
  (_, index) => index + 1,
);

interface SectionFormProps {
  storeSlug: string;
  storeName: string;
  storeDescription: string | null;
  section: OwnerStoreSection;
  locales: Locale[];
  defaultLocale: Locale;
  activeLocale: Locale;
  onActiveLocaleChange: (locale: Locale) => void;
  productOptions: SectionProductOption[];
  activeProductCount: number;
  isBusy: boolean;
  onChange: (
    updater: (current: OwnerStoreSection) => OwnerStoreSection,
  ) => void;
  onImageProof: (url: string, key: string, proof: string) => void;
  onUploadingChange?: (isUploading: boolean) => void;
}

const imageRejectionMessages: Record<string, string> = {
  "file-type": "isn't a JPEG, PNG, WebP or AVIF image",
  "file-too-large": "is larger than 4 MB",
  "too-many-files": "only one image can be uploaded at a time",
};

const noSelection: string[] = [];

function describeRejected(rejected: FileRejection[]) {
  return rejected
    .map(
      ({ file, reasons }) =>
        `${file.name} ${imageRejectionMessages[reasons[0] ?? ""] ?? "can't be uploaded"}.`,
    )
    .join(" ");
}

function updateTranslationField(
  section: OwnerStoreSection,
  locale: Locale,
  field: string,
  value: string,
): OwnerStoreSection {
  const currentTranslations = section.translations as Record<
    string,
    Record<string, string | undefined> | undefined
  >;
  const nextLocale = { ...currentTranslations[locale], [field]: value };
  return {
    ...section,
    translations: {
      ...currentTranslations,
      [locale]: nextLocale,
    },
  } as OwnerStoreSection;
}

export function SectionForm({
  storeSlug,
  storeName,
  storeDescription,
  section,
  locales,
  defaultLocale,
  activeLocale,
  onActiveLocaleChange,
  productOptions,
  activeProductCount,
  isBusy,
  onChange,
  onImageProof,
  onUploadingChange,
}: SectionFormProps) {
  const id = useId();
  const locale = locales.includes(activeLocale) ? activeLocale : defaultLocale;
  const fallbackNote = getMissingTranslationNote(
    section,
    locales,
    defaultLocale,
    locale,
  );

  function renderLocalizedFields(panelLocale: Locale) {
    const dir = getDirection(panelLocale);
    const fieldId = (name: string) => `${id}-${panelLocale}-${name}`;

    switch (section.kind) {
      case "announcement_bar":
        return (
          <div className="flex flex-col gap-1.5">
            <Label
              htmlFor={fieldId("text")}
              className="text-[13px]/5 font-medium"
            >
              Text
            </Label>
            <Input
              id={fieldId("text")}
              lang={panelLocale}
              dir={dir}
              value={getLocaleValue(section, panelLocale, "text")}
              maxLength={maxAnnouncementTextLength}
              placeholder="Free shipping on orders over $75."
              onChange={(event) =>
                onChange((current) =>
                  updateTranslationField(
                    current,
                    panelLocale,
                    "text",
                    event.target.value,
                  ),
                )
              }
              className="h-8 rounded-md text-[13px]"
            />
          </div>
        );

      case "cover":
        return (
          <div className="flex flex-col gap-4.5">
            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor={fieldId("heading")}
                className="text-[13px]/5 font-medium"
              >
                Headline
              </Label>
              <Input
                id={fieldId("heading")}
                lang={panelLocale}
                dir={dir}
                value={getLocaleValue(section, panelLocale, "heading")}
                maxLength={maxSectionHeadingLength}
                placeholder={storeName}
                onChange={(event) =>
                  onChange((current) =>
                    updateTranslationField(
                      current,
                      panelLocale,
                      "heading",
                      event.target.value,
                    ),
                  )
                }
                className="h-8 rounded-md text-[13px]"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor={fieldId("body")}
                className="text-[13px]/5 font-medium"
              >
                Tagline
              </Label>
              <Input
                id={fieldId("body")}
                lang={panelLocale}
                dir={dir}
                value={getLocaleValue(section, panelLocale, "body")}
                maxLength={maxCoverTaglineLength}
                placeholder={
                  storeDescription ??
                  "Decks, wheels and hardware for street skating."
                }
                onChange={(event) =>
                  onChange((current) =>
                    updateTranslationField(
                      current,
                      panelLocale,
                      "body",
                      event.target.value,
                    ),
                  )
                }
                className="h-8 rounded-md text-[13px]"
              />
            </div>
          </div>
        );

      case "featured_products":
        return (
          <div className="flex flex-col gap-1.5">
            <Label
              htmlFor={fieldId("heading")}
              className="text-[13px]/5 font-medium"
            >
              Heading
            </Label>
            <Input
              id={fieldId("heading")}
              lang={panelLocale}
              dir={dir}
              value={getLocaleValue(section, panelLocale, "heading")}
              maxLength={maxSectionHeadingLength}
              placeholder="Featured"
              onChange={(event) =>
                onChange((current) =>
                  updateTranslationField(
                    current,
                    panelLocale,
                    "heading",
                    event.target.value,
                  ),
                )
              }
              className="h-8 rounded-md text-[13px]"
            />
          </div>
        );

      case "product_grid":
        return (
          <div className="flex flex-col gap-1.5">
            <Label
              htmlFor={fieldId("heading")}
              className="text-[13px]/5 font-medium"
            >
              Heading
            </Label>
            <Input
              id={fieldId("heading")}
              lang={panelLocale}
              dir={dir}
              value={getLocaleValue(section, panelLocale, "heading")}
              maxLength={maxSectionHeadingLength}
              placeholder="Everything in the shop"
              onChange={(event) =>
                onChange((current) =>
                  updateTranslationField(
                    current,
                    panelLocale,
                    "heading",
                    event.target.value,
                  ),
                )
              }
              className="h-8 rounded-md text-[13px]"
            />
          </div>
        );

      case "latest_posts":
        return (
          <div className="flex flex-col gap-1.5">
            <Label
              htmlFor={fieldId("heading")}
              className="text-[13px]/5 font-medium"
            >
              Heading
            </Label>
            <Input
              id={fieldId("heading")}
              lang={panelLocale}
              dir={dir}
              value={getLocaleValue(section, panelLocale, "heading")}
              maxLength={maxSectionHeadingLength}
              placeholder="Latest posts"
              onChange={(event) =>
                onChange((current) =>
                  updateTranslationField(
                    current,
                    panelLocale,
                    "heading",
                    event.target.value,
                  ),
                )
              }
              className="h-8 rounded-md text-[13px]"
            />
          </div>
        );

      case "image_with_text": {
        const linkValue = section.settings.link ?? "";
        const isLinkInvalid =
          linkValue.trim().length > 0 &&
          normalizeSectionLink(linkValue) === undefined;

        return (
          <div className="flex flex-col gap-4.5">
            <SectionImageField
              storeSlug={storeSlug}
              sectionId={section.id}
              imageUrl={section.settings.imageUrl}
              hintDesktop="Shown at 4:5. JPEG, PNG, WebP or AVIF."
              hintMobile="Shown at 4:5."
              isBusy={isBusy}
              onUploaded={(uploaded) => {
                onImageProof(uploaded.url, uploaded.key, uploaded.proof);
                onChange((current) =>
                  current.kind === "image_with_text"
                    ? {
                        ...current,
                        settings: {
                          ...current.settings,
                          imageUrl: uploaded.url,
                          imageKey: uploaded.key,
                        },
                      }
                    : current,
                );
              }}
              onRemove={() =>
                onChange((current) =>
                  current.kind === "image_with_text"
                    ? {
                        ...current,
                        settings: {
                          ...current.settings,
                          imageUrl: null,
                          imageKey: null,
                        },
                      }
                    : current,
                )
              }
              onUploadingChange={onUploadingChange}
            />

            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor={fieldId("heading")}
                className="text-[13px]/5 font-medium"
              >
                Heading
              </Label>
              <Input
                id={fieldId("heading")}
                lang={panelLocale}
                dir={dir}
                value={getLocaleValue(section, panelLocale, "heading")}
                maxLength={maxSectionHeadingLength}
                placeholder="Pressed in Ohio"
                onChange={(event) =>
                  onChange((current) =>
                    updateTranslationField(
                      current,
                      panelLocale,
                      "heading",
                      event.target.value,
                    ),
                  )
                }
                className="h-8 rounded-md text-[13px]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor={fieldId("body")}
                className="text-[13px]/5 font-medium"
              >
                Text
              </Label>
              <Textarea
                id={fieldId("body")}
                lang={panelLocale}
                dir={dir}
                value={getLocaleValue(section, panelLocale, "body")}
                maxLength={maxImageWithTextBodyLength}
                placeholder="Every deck is pressed in Ohio from seven-ply maple and ships within two days."
                onChange={(event) =>
                  onChange((current) =>
                    updateTranslationField(
                      current,
                      panelLocale,
                      "body",
                      event.target.value,
                    ),
                  )
                }
                className="min-h-23 rounded-md text-[13px]/5 lg:min-h-18"
              />
            </div>

            <div className="grid grid-cols-1 gap-4.5 sm:grid-cols-2 sm:gap-3">
              <div className="flex flex-col gap-1.5">
                <Label
                  htmlFor={fieldId("buttonLabel")}
                  className="text-[13px]/5 font-medium"
                >
                  Button label
                </Label>
                <Input
                  id={fieldId("buttonLabel")}
                  lang={panelLocale}
                  dir={dir}
                  value={getLocaleValue(section, panelLocale, "buttonLabel")}
                  maxLength={maxButtonLabelLength}
                  placeholder="About the shop"
                  onChange={(event) =>
                    onChange((current) =>
                      updateTranslationField(
                        current,
                        panelLocale,
                        "buttonLabel",
                        event.target.value,
                      ),
                    )
                  }
                  className="h-8 rounded-md text-[13px]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label
                  htmlFor={fieldId("link")}
                  className="text-[13px]/5 font-medium"
                >
                  Link
                </Label>
                <Input
                  id={fieldId("link")}
                  dir="ltr"
                  value={linkValue}
                  maxLength={maxSectionLinkLength}
                  aria-invalid={isLinkInvalid || undefined}
                  placeholder="/collections/decks"
                  onChange={(event) =>
                    onChange((current) =>
                      current.kind === "image_with_text"
                        ? {
                            ...current,
                            settings: {
                              ...current.settings,
                              link: event.target.value || null,
                            },
                          }
                        : current,
                    )
                  }
                  className="h-8 rounded-md font-mono text-[13px]"
                />
                {isLinkInvalid ? (
                  <p role="alert" className="text-xs/4 text-destructive">
                    Use a store path starting with / or an https:// link.
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span
                id={fieldId("layout-label")}
                className="text-[13px]/5 font-medium"
              >
                Layout
              </span>
              <SegmentedControl
                aria-labelledby={fieldId("layout-label")}
                value={section.settings.layout}
                onValueChange={(value) => {
                  if (value !== "image_left" && value !== "image_right") return;
                  onChange((current) =>
                    current.kind === "image_with_text"
                      ? {
                          ...current,
                          settings: { ...current.settings, layout: value },
                        }
                      : current,
                  );
                }}
                className="grid w-full grid-cols-2"
              >
                <SegmentedControlItem value="image_left">
                  Image left
                </SegmentedControlItem>
                <SegmentedControlItem value="image_right">
                  Image right
                </SegmentedControlItem>
              </SegmentedControl>
              <p className="text-xs/4 text-muted-foreground lg:hidden">
                On phones the image always sits on top.
              </p>
            </div>
          </div>
        );
      }

      case "rich_text":
        return (
          <div className="flex flex-col gap-4.5">
            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor={fieldId("heading")}
                className="text-[13px]/5 font-medium"
              >
                Heading
              </Label>
              <Input
                id={fieldId("heading")}
                lang={panelLocale}
                dir={dir}
                value={getLocaleValue(section, panelLocale, "heading")}
                maxLength={maxRichTextHeadingLength}
                placeholder="Our story"
                onChange={(event) =>
                  onChange((current) =>
                    updateTranslationField(
                      current,
                      panelLocale,
                      "heading",
                      event.target.value,
                    ),
                  )
                }
                className="h-8 rounded-md text-[13px]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor={fieldId("body")}
                className="text-[13px]/5 font-medium"
              >
                Text
              </Label>
              <Textarea
                id={fieldId("body")}
                lang={panelLocale}
                dir={dir}
                value={getLocaleValue(section, panelLocale, "body")}
                maxLength={maxRichTextBodyLength}
                placeholder="Kickflip Supply started in a garage in 2014. We still test every deck before it ships."
                onChange={(event) =>
                  onChange((current) =>
                    updateTranslationField(
                      current,
                      panelLocale,
                      "body",
                      event.target.value,
                    ),
                  )
                }
                className="min-h-36 rounded-md text-[13px]/5"
              />
              <p className="text-xs/4 text-muted-foreground">
                Leave a blank line between paragraphs.
              </p>
            </div>
          </div>
        );
    }
  }

  function renderSharedSettings() {
    switch (section.kind) {
      case "announcement_bar": {
        const linkValue = section.settings.link ?? "";
        const isLinkInvalid =
          linkValue.trim().length > 0 &&
          normalizeSectionLink(linkValue) === undefined;
        return (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-link`} className="text-[13px]/5 font-medium">
              Link
            </Label>
            <Input
              id={`${id}-link`}
              dir="ltr"
              value={linkValue}
              maxLength={maxSectionLinkLength}
              aria-invalid={isLinkInvalid || undefined}
              placeholder="/collections/decks"
              onChange={(event) =>
                onChange((current) =>
                  current.kind === "announcement_bar"
                    ? {
                        ...current,
                        settings: {
                          ...current.settings,
                          link: event.target.value || null,
                        },
                      }
                    : current,
                )
              }
              className="h-8 rounded-md font-mono text-[13px]"
            />
            {isLinkInvalid ? (
              <p role="alert" className="text-xs/4 text-destructive">
                Use a store path starting with / or an https:// link.
              </p>
            ) : (
              <p className="text-xs/4 text-muted-foreground">
                Optional. Leave empty for plain text.
              </p>
            )}
          </div>
        );
      }

      case "cover":
        return (
          <div className="flex flex-col gap-4.5">
            <div className="flex flex-col gap-1.5">
              <span
                id={`${id}-cover-bg-label`}
                className="text-[13px]/5 font-medium"
              >
                Background
              </span>
              <SegmentedControl
                aria-labelledby={`${id}-cover-bg-label`}
                value={section.settings.background}
                onValueChange={(value) => {
                  if (value !== "accent" && value !== "photo") return;
                  onChange((current) =>
                    current.kind === "cover"
                      ? {
                          ...current,
                          settings: {
                            ...current.settings,
                            background: value,
                          },
                        }
                      : current,
                  );
                }}
                className="grid w-full grid-cols-2"
              >
                <SegmentedControlItem value="accent">
                  Accent
                </SegmentedControlItem>
                <SegmentedControlItem value="photo">Photo</SegmentedControlItem>
              </SegmentedControl>
            </div>

            {section.settings.background === "photo" ? (
              <div className="flex flex-col gap-2">
                <SectionImageField
                  storeSlug={storeSlug}
                  sectionId={section.id}
                  imageUrl={section.settings.imageUrl}
                  hintDesktop="JPEG, PNG, WebP or AVIF, up to 4 MB. A dark scrim keeps white text readable."
                  hintMobile="JPEG, PNG, WebP or AVIF, up to 4 MB."
                  isBusy={isBusy}
                  onUploaded={(uploaded) => {
                    onImageProof(uploaded.url, uploaded.key, uploaded.proof);
                    onChange((current) =>
                      current.kind === "cover"
                        ? {
                            ...current,
                            settings: {
                              ...current.settings,
                              background: "photo",
                              imageUrl: uploaded.url,
                              imageKey: uploaded.key,
                            },
                          }
                        : current,
                    );
                  }}
                  onRemove={() =>
                    onChange((current) =>
                      current.kind === "cover"
                        ? {
                            ...current,
                            settings: {
                              ...current.settings,
                              imageUrl: null,
                              imageKey: null,
                            },
                          }
                        : current,
                    )
                  }
                  onUploadingChange={onUploadingChange}
                />
                {!section.settings.imageUrl ? (
                  <p className="text-xs/4 text-muted-foreground">
                    Upload a photo to use it here. Until you do, the cover uses
                    the accent color.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        );

      case "featured_products":
        return (
          <FeaturedProductsPicker
            productIds={section.settings.productIds}
            options={productOptions}
            onChange={(nextIds) =>
              onChange((current) =>
                current.kind === "featured_products"
                  ? {
                      ...current,
                      settings: { ...current.settings, productIds: nextIds },
                    }
                  : current,
              )
            }
          />
        );

      case "product_grid":
        return (
          <p className="text-xs/4.5 text-muted-foreground">
            Shows every active product ({activeProductCount}). Sort appears
            automatically when the store has 9 or more products.
          </p>
        );

      case "latest_posts":
        return (
          <div className="flex flex-col gap-1.5">
            <span
              id={`${id}-count-label`}
              className="text-[13px]/5 font-medium"
            >
              Posts to show
            </span>
            <SegmentedControl
              aria-labelledby={`${id}-count-label`}
              value={String(section.settings.count)}
              onValueChange={(value) => {
                const count = Number(value);
                if (!latestPostCounts.includes(count)) return;
                onChange((current) =>
                  current.kind === "latest_posts"
                    ? { ...current, settings: { ...current.settings, count } }
                    : current,
                );
              }}
              className="grid w-full grid-cols-6"
            >
              {latestPostCounts.map((count) => (
                <SegmentedControlItem key={count} value={String(count)}>
                  {count}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
            <p className="text-xs/4.5 text-muted-foreground">
              Shows your newest published posts, with a link to the blog. The
              section stays hidden until a post is live.
            </p>
          </div>
        );

      case "image_with_text":
      case "rich_text":
        return null;
    }
  }

  const sharedBeforeLocalized = section.kind === "cover";
  const shared = renderSharedSettings();

  return (
    <div className="flex flex-col gap-4.5">
      {locales.length > 1 ? (
        <Tabs
          value={locale}
          onValueChange={(value) => {
            const next = locales.find((item) => item === value);
            if (next) onActiveLocaleChange(next);
          }}
        >
          <TabsList aria-label="Section language" variant="line">
            {locales.map((item) => {
              const isMissing = isLocaleMissingPrimaryText(
                section,
                item,
                defaultLocale,
              );
              return (
                <TabsTab key={item} value={item} lang={item} variant="line">
                  <span>{getLocaleTitle(item)}</span>
                  {isMissing ? (
                    <>
                      <span
                        aria-hidden="true"
                        className="size-1.5 rounded-full bg-warning"
                      />
                      <span className="sr-only">not translated</span>
                    </>
                  ) : null}
                </TabsTab>
              );
            })}
          </TabsList>

          {locales.map((panelLocale) => (
            <TabsPanel
              key={panelLocale}
              value={panelLocale}
              className="flex flex-col gap-4.5 pt-4.5 outline-none"
            >
              {sharedBeforeLocalized ? shared : null}
              {renderLocalizedFields(panelLocale)}
              {!sharedBeforeLocalized ? shared : null}
            </TabsPanel>
          ))}
        </Tabs>
      ) : (
        <div className="flex flex-col gap-4.5">
          {sharedBeforeLocalized ? shared : null}
          {renderLocalizedFields(locale)}
          {!sharedBeforeLocalized ? shared : null}
        </div>
      )}

      {fallbackNote ? (
        <p className="text-xs/4 text-muted-foreground">{fallbackNote}</p>
      ) : null}
    </div>
  );
}

interface SectionImageFieldProps {
  storeSlug: string;
  sectionId: string;
  imageUrl: string | null;
  hintDesktop: string;
  hintMobile: string;
  isBusy: boolean;
  onUploaded: (file: { url: string; key: string; proof: string }) => void;
  onRemove: () => void;
  onUploadingChange?: (isUploading: boolean) => void;
}

function SectionImageField({
  storeSlug,
  sectionId,
  imageUrl,
  hintDesktop,
  hintMobile,
  isBusy,
  onUploaded,
  onRemove,
  onUploadingChange,
}: SectionImageFieldProps) {
  const [uploadError, setUploadError] = useState("");
  const scope = `${storeSlug}:section:${sectionId}`;
  const { uploads, isUploading } = useFileUploads(scope);

  async function uploadImage(file: File) {
    setUploadError("");
    onUploadingChange?.(true);
    try {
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
            return {
              value: { url: data.url, key: data.key, proof: data.proof },
            };
          }
          return {
            error: "The image didn't finish saving. Try again.",
          };
        },
        "The image upload failed. Check your connection and try again.",
      );
      if (uploaded) onUploaded(uploaded);
    } finally {
      onUploadingChange?.(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px]/5 font-medium">Image</span>
      <FileInput
        value={[...uploads.keys()]}
        accept={[...storeCoverTypes]}
        maxSize={maxStoreCoverBytes}
        maxFiles={1}
        disabled={isBusy}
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
          <div className="relative flex size-18 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary shadow-[0_0_0_1px_var(--border)]">
            {imageUrl ? (
              <Image
                src={imageUrl}
                alt=""
                fill
                sizes="72px"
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
                disabled={isUploading || isBusy}
                className="h-7 rounded-md px-3 text-[13px]/7 font-medium"
              >
                {imageUrl ? "Replace image" : "Upload image"}
              </FileInputTrigger>
              {imageUrl ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isUploading || isBusy}
                  onClick={onRemove}
                  className="h-7 rounded-md px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  Remove<span className="sr-only"> image</span>
                </Button>
              ) : null}
            </div>
            <p className="text-xs/4 text-muted-foreground">
              <span className="hidden lg:inline">{hintDesktop}</span>
              <span className="lg:hidden">{hintMobile}</span>
            </p>
          </div>
        </div>
        <FileInputList
          aria-label="Section image upload"
          className="empty:hidden"
        >
          <FileUploadRow
            uploads={uploads}
            onRetry={(file) => void uploadImage(file)}
          />
        </FileInputList>
        {uploadError ? (
          <p role="alert" className="text-xs/4 text-destructive">
            {uploadError}
          </p>
        ) : null}
      </FileInput>
    </div>
  );
}

interface FeaturedProductsPickerProps {
  productIds: string[];
  options: SectionProductOption[];
  onChange: (productIds: string[]) => void;
}

function FeaturedProductsPicker({
  productIds,
  options,
  onChange,
}: FeaturedProductsPickerProps) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);

  const optionById = new Map(options.map((option) => [option.id, option]));
  const picked = productIds.flatMap((productId) => {
    const option = optionById.get(productId);
    return option ? [option] : [];
  });
  const pickedSet = new Set(picked.map((item) => item.id));
  const available = options.filter((option) => !pickedSet.has(option.id));
  const isAtLimit = picked.length >= maxFeaturedProducts;

  function addProduct(productId: string) {
    if (isAtLimit || pickedSet.has(productId)) return;
    onChange([...picked.map((item) => item.id), productId]);
  }

  function removeProduct(productId: string) {
    onChange(
      picked.filter((item) => item.id !== productId).map((item) => item.id),
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={`${id}-picker`} className="text-[13px]/5 font-medium">
          Products
        </Label>
        <span className="text-xs/4 text-muted-foreground tabular-nums">
          {picked.length} of {maxFeaturedProducts}
        </span>
      </div>

      {!isAtLimit ? (
        <Combobox
          multiple
          value={noSelection}
          open={isOpen}
          onOpenChange={setIsOpen}
          onValueChange={(value) => {
            const [productId] = value;
            if (typeof productId !== "string") return;
            addProduct(productId);
            setIsOpen(false);
          }}
        >
          <ComboboxInput
            id={`${id}-picker`}
            placeholder="Search products to feature…"
            dir="auto"
            className="h-8 w-full rounded-md text-[13px]"
          />
          <ComboboxContent>
            <ComboboxEmpty>
              {available.length > 0
                ? "No products match."
                : options.length === 0
                  ? "No active products yet."
                  : "Every active product is already selected."}
            </ComboboxEmpty>
            <ComboboxList>
              {available.map((option) => (
                <ComboboxItem
                  key={option.id}
                  value={option.id}
                  label={option.name}
                >
                  <ProductThumb url={option.imageUrl} />
                  <span className="truncate">{option.name}</span>
                  {option.status === "draft" ? (
                    <span className="ms-auto text-xs text-muted-foreground">
                      Draft
                    </span>
                  ) : null}
                </ComboboxItem>
              ))}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      ) : (
        <p className="text-xs/4 text-muted-foreground">
          Up to {maxFeaturedProducts} products can be featured in one section.
        </p>
      )}

      {picked.length > 0 ? (
        <Sortable
          aria-label="Featured products"
          value={picked.map((item) => item.id)}
          onValueChange={onChange}
          getItemLabel={(productId) => optionById.get(productId)?.name}
          className="flex flex-col rounded-lg border border-border bg-card"
        >
          {({ order }) =>
            order.map((productId) => {
              const product = optionById.get(productId);
              if (!product) return null;
              return (
                <SortableItem
                  key={product.id}
                  value={product.id}
                  className="flex scroll-mb-16 items-center gap-2.5 border-b border-border bg-card py-2 ps-1.5 pe-2.5 select-none first:rounded-t-lg last:rounded-b-lg last:border-b-0 data-dragging:z-10 data-dragging:[translate:var(--drag-x,0)_var(--drag-y,0)] data-dragging:rounded-lg data-dragging:shadow-lg data-moving:relative data-moving:z-10 data-moving:rounded-lg data-moving:ring-2 data-moving:ring-ring"
                >
                  <SortableHandle
                    value={product.id}
                    aria-label={`Reorder ${product.name}`}
                    className="flex size-7 shrink-0 cursor-grab items-center justify-center rounded-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
                  >
                    <GripVerticalIcon aria-hidden="true" className="size-3.5" />
                  </SortableHandle>
                  <ProductThumb url={product.imageUrl} />
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="truncate text-[13px]/5 font-medium">
                      {product.name}
                    </span>
                    {product.status === "draft" ? (
                      <Badge className="shrink-0 bg-muted text-muted-foreground">
                        Draft
                      </Badge>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${product.name}`}
                    onClick={() => removeProduct(product.id)}
                    className="size-7 shrink-0"
                  >
                    <XIcon aria-hidden="true" className="size-3.5" />
                  </Button>
                </SortableItem>
              );
            })
          }
        </Sortable>
      ) : (
        <p className="rounded-lg border border-dashed border-border p-4 text-xs/4.5 text-muted-foreground">
          No products picked yet. Pick up to {maxFeaturedProducts} active
          products above; featured sections never show a sort menu.
        </p>
      )}
    </div>
  );
}

function ProductThumb({ url }: { url: string | null }) {
  if (!url) {
    return (
      <span
        aria-hidden="true"
        className="flex size-6 shrink-0 items-center justify-center rounded-[5px] bg-muted text-muted-foreground"
      >
        <PackageIcon className="size-3.5" />
      </span>
    );
  }
  return (
    <Image
      src={url}
      alt=""
      width={24}
      height={24}
      className="size-6 shrink-0 rounded-[5px] bg-muted object-cover"
    />
  );
}
