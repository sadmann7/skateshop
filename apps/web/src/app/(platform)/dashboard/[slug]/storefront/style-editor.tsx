"use client";

import type * as React from "react";

import { Button } from "@skateshop/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@skateshop/ui/components/dialog";
import { Input } from "@skateshop/ui/components/input";
import {
  RadioGroup,
  RadioGroupItem,
} from "@skateshop/ui/components/radio-group";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@skateshop/ui/components/segmented-control";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectItemIcon,
  SelectTrigger,
  SelectValue,
} from "@skateshop/ui/components/select";
import { cn } from "@skateshop/ui/lib/utils";
import { XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";

import type { Locale } from "@/lib/locales";

import { useLeaveGuard } from "@/hooks/use-leave-guard";
import {
  defaultStoreAccent,
  defaultStoreAccentForeground,
  getAccentEdges,
  getStoreThemeStyle,
  hasStoreAccent,
  normalizeHexColor,
  resolveAccentContrast,
  storeAccentPresets,
} from "@/lib/store-branding";
import {
  getStoreStyleAttributes,
  resolveStoreStyle,
  storeAccentStrengths,
  storeBodyFonts,
  storeColorModes,
  storeHeadingFonts,
  type StoreStyle,
  storeStyleDefaults,
  storeStyles,
} from "@/lib/store-styles";

import { publishStoreStyleAction, type StyleSaveInput } from "./actions";
import {
  bodyFontOptions,
  colorModeOptions,
  headingFontOptions,
  strengthOptions,
  styleOptions,
} from "./style-options";
import { StylePreview } from "./style-preview";

interface StyleEditorProps {
  slug: string;
  storePath: string;
  defaultLocale: Locale;
  locales: Locale[];
  initialValues: StyleSaveInput;
}

const defaultOption = "default";

function countChanges(draft: StyleSaveInput, saved: StyleSaveInput) {
  return (Object.keys(saved) as (keyof StyleSaveInput)[]).filter(
    (key) => draft[key] !== saved[key],
  ).length;
}

function describeAccent(hex: string) {
  const contrast = resolveAccentContrast(hex);
  if (!contrast) return null;
  const edges = getAccentEdges(contrast.hex);
  const sentences = [
    `${contrast.tone === "dark" ? "Black" : "White"} text, ${contrast.ratio.toFixed(1)}:1.`,
  ];
  if (edges?.onLight) {
    sentences.push(
      `Gets an edge on white, where it’s ${edges.onLight.toFixed(1)}:1.`,
    );
  }
  if (edges?.onDark) {
    sentences.push(
      `Gets an edge on dark, where it’s ${edges.onDark.toFixed(1)}:1.`,
    );
  }
  return { contrast, text: sentences.join(" ") };
}

export function StyleEditor({
  slug,
  storePath,
  defaultLocale,
  locales,
  initialValues,
}: StyleEditorProps) {
  const router = useRouter();
  const id = useId();
  const [isPending, startTransition] = useTransition();
  const [saved, setSaved] = useState(initialValues);
  const [draft, setDraft] = useState(initialValues);
  const [hexInput, setHexInput] = useState(initialValues.accentColor ?? "");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  const trimmedHex = hexInput.trim();
  const accent = trimmedHex ? describeAccent(trimmedHex) : null;
  const isAccentValid = !trimmedHex || Boolean(accent?.contrast.isAccessible);
  const isHexPending =
    (normalizeHexColor(trimmedHex) ?? trimmedHex) !== (draft.accentColor ?? "");
  const changeCount =
    countChanges(draft, saved) +
    (isHexPending && draft.accentColor === saved.accentColor ? 1 : 0);
  const hasChanges = changeCount > 0;
  const defaults = storeStyleDefaults[draft.style];
  const styleName = styleOptions[draft.style].name;

  useLeaveGuard(hasChanges);

  const previewDraft = useMemo(
    () => ({
      attributes: getStoreStyleAttributes(
        resolveStoreStyle(draft),
        hasStoreAccent(draft.accentColor),
      ),
      themeStyle: getStoreThemeStyle(draft.accentColor),
    }),
    [draft],
  );

  function update(patch: Partial<StyleSaveInput>) {
    setDraft((current) => ({ ...current, ...patch }));
    setError("");
    setStatus("");
  }

  function updateHex(value: string) {
    setHexInput(value);
    setError("");
    setStatus("");
    const trimmed = value.trim();
    if (!trimmed) {
      update({ accentColor: null });
      return;
    }
    const contrast = resolveAccentContrast(trimmed);
    if (contrast?.isAccessible) update({ accentColor: contrast.hex });
  }

  function handleDiscard() {
    setDraft(saved);
    setHexInput(saved.accentColor ?? "");
    setError("");
    setStatus("");
  }

  function handlePublish() {
    if (!isAccentValid) {
      setError(
        accent?.contrast.suggestion
          ? `That accent is hard to read with black or white text. Try ${accent.contrast.suggestion}.`
          : "Enter a 6-digit hex color such as #FFC800.",
      );
      return;
    }
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof publishStoreStyleAction>>;
      try {
        result = await publishStoreStyleAction(slug, draft);
      } catch {
        setError(
          "Changes couldn't be published. Reload the page and try again.",
        );
        return;
      }
      if (result.error || !result.saved) {
        setError(result.error ?? "Changes couldn't be published.");
        return;
      }
      setSaved(result.saved);
      setStatus("Published.");
      router.refresh();
    });
  }

  const preview = (initialDevice: "desktop" | "phone", className?: string) => (
    <StylePreview
      storePath={storePath}
      defaultLocale={defaultLocale}
      locales={locales}
      draft={previewDraft}
      isPublished={!hasChanges}
      colorMode={draft.colorMode}
      initialDevice={initialDevice}
      className={className}
    />
  );

  return (
    <div className="flex min-w-0 flex-1">
      <div className="flex w-full min-w-0 flex-col border-border lg:w-110 lg:shrink-0 lg:border-e">
        <div className="hidden h-14 shrink-0 items-center justify-between border-b border-border bg-card px-5 lg:flex">
          <h2 className="text-base/6 font-medium tracking-[-0.012em]">Style</h2>
          <p className="text-xs/4 text-muted-foreground tabular-nums">
            Changes since publishing: {changeCount}
          </p>
        </div>

        <div className="flex flex-col gap-3 px-4 pt-3 pb-5 lg:px-5 lg:py-4">
          <Card
            titleId={`${id}-style`}
            title="Style"
            description="Sets the type, corners and how strongly the accent shows. Layout and checkout stay the same."
          >
            <RadioGroup
              aria-labelledby={`${id}-style`}
              value={draft.style}
              onValueChange={(value) => {
                if (storeStyles.includes(value as StoreStyle)) {
                  update({ style: value as StoreStyle });
                }
              }}
              className="gap-2"
            >
              {storeStyles.map((style) => (
                <StyleOption
                  key={style}
                  style={style}
                  accentColor={draft.accentColor}
                />
              ))}
            </RadioGroup>
          </Card>

          <Card
            titleId={`${id}-accent`}
            title="Accent"
            description="Used on the cover, buttons and stock badges."
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <RadioGroup
                aria-labelledby={`${id}-accent`}
                value={
                  storeAccentPresets.find(
                    (preset) => preset.hex === draft.accentColor,
                  )?.hex ?? null
                }
                onValueChange={(value) => {
                  if (typeof value === "string") updateHex(value);
                }}
                className="flex w-auto items-center gap-2.5"
              >
                {storeAccentPresets.map((preset) => (
                  <label
                    key={preset.hex}
                    style={{ backgroundColor: preset.hex }}
                    className="relative flex size-6 shrink-0 cursor-pointer rounded-full shadow-[0_0_0_1px_rgb(0_0_0/8%)] has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-data-checked:shadow-[0_0_0_2px_var(--card),0_0_0_3.5px_var(--foreground)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/8%)]"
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
                aria-label="Accent hex color"
                value={hexInput}
                placeholder="#FFC800"
                maxLength={7}
                spellCheck={false}
                autoCapitalize="characters"
                aria-invalid={!isAccentValid || undefined}
                onChange={(event) => updateHex(event.target.value)}
                onBlur={() => {
                  const normalized = normalizeHexColor(hexInput);
                  if (normalized) setHexInput(normalized);
                }}
                className="h-8 w-24 shrink-0 rounded-md px-2.5 font-mono text-[13px] uppercase"
              />
            </div>

            <AccentNote
              hex={trimmedHex}
              accent={accent}
              onUseSuggestion={updateHex}
            />

            <ChoiceField
              label="Strength"
              value={draft.accentStrength}
              defaultLabel={strengthOptions[defaults.accentStrength]}
              styleName={styleName}
              description="Subtle, Standard, Bold or Tint."
              changedDescription={null}
              onReset={() => update({ accentStrength: null })}
            >
              <Select
                value={draft.accentStrength ?? defaultOption}
                onValueChange={(value) =>
                  update({
                    accentStrength:
                      value === defaultOption
                        ? null
                        : (value as StyleSaveInput["accentStrength"]),
                  })
                }
              >
                <ChoiceTrigger label="Strength">
                  {draft.accentStrength
                    ? strengthOptions[draft.accentStrength]
                    : `Style default · ${strengthOptions[defaults.accentStrength]}`}
                </ChoiceTrigger>
                <SelectContent
                  alignItemWithTrigger={false}
                  className="rounded-lg"
                >
                  <SelectGroup>
                    <SelectItem
                      value={defaultOption}
                      className="h-8 rounded-md"
                    >
                      Style default
                    </SelectItem>
                    {storeAccentStrengths.map((strength) => (
                      <SelectItem
                        key={strength}
                        value={strength}
                        className="h-8 rounded-md"
                      >
                        {strengthOptions[strength]}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </ChoiceField>
          </Card>

          <Card
            titleId={`${id}-fonts`}
            title="Fonts"
            description="Each follows the style until you change it."
          >
            <div className="flex flex-col gap-3.5">
              <ChoiceField
                label="Heading font"
                value={draft.headingFont}
                defaultLabel={headingFontOptions[defaults.headingFont].name}
                styleName={styleName}
                description="Store name, cover and section headings."
                changedDescription="Store name, cover and section headings."
                onReset={() => update({ headingFont: null })}
              >
                <FontSelect
                  label="Heading font"
                  value={draft.headingFont}
                  fonts={storeHeadingFonts}
                  options={headingFontOptions}
                  defaultFont={defaults.headingFont}
                  styleName={styleName}
                  onChange={(headingFont) => update({ headingFont })}
                />
              </ChoiceField>
              <ChoiceField
                label="Body font"
                value={draft.bodyFont}
                defaultLabel={bodyFontOptions[defaults.bodyFont].name}
                styleName={styleName}
                description="Product names, prices and text."
                changedDescription="Product names, prices and text."
                onReset={() => update({ bodyFont: null })}
              >
                <FontSelect
                  label="Body font"
                  value={draft.bodyFont}
                  fonts={storeBodyFonts}
                  options={bodyFontOptions}
                  defaultFont={defaults.bodyFont}
                  styleName={styleName}
                  onChange={(bodyFont) => update({ bodyFont })}
                />
              </ChoiceField>
            </div>
            <p className="text-xs/4 text-muted-foreground">
              Archivo is for headings only. Arabic always uses IBM Plex Sans
              Arabic for both.
            </p>
          </Card>

          <Card
            titleId={`${id}-mode`}
            title="Colour mode"
            description="Which theme buyers see."
          >
            <div className="flex flex-col gap-1.5">
              <SegmentedControl
                aria-labelledby={`${id}-mode`}
                value={draft.colorMode}
                onValueChange={(value) =>
                  update({ colorMode: value as StyleSaveInput["colorMode"] })
                }
                className="flex w-full"
              >
                {storeColorModes.map((mode) => (
                  <SegmentedControlItem
                    key={mode}
                    value={mode}
                    className="flex-1"
                  >
                    {colorModeOptions[mode]}
                  </SegmentedControlItem>
                ))}
              </SegmentedControl>
              <p className="text-xs/4 text-muted-foreground">
                System follows each buyer’s device. Both themes always ship.
              </p>
            </div>
          </Card>
        </div>

        <div className="sticky bottom-0 z-10 mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-border bg-card px-4 py-3 lg:px-5">
          <p role="alert" className="text-xs/4 text-destructive empty:hidden">
            {error}
          </p>
          <p
            role="status"
            className="me-auto text-xs/4 text-muted-foreground empty:hidden"
          >
            {status}
          </p>
          <Dialog>
            <DialogTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  className="h-8 rounded-md px-3 text-[13px] lg:hidden"
                />
              }
            >
              Preview
            </DialogTrigger>
            <DialogContent className="fixed inset-0 flex h-dvh w-full flex-col gap-3 bg-background p-4">
              <div className="flex items-center justify-between">
                <DialogTitle className="text-base/6 font-medium">
                  Preview
                </DialogTitle>
                <DialogClose
                  aria-label="Close preview"
                  className="flex size-8 items-center justify-center rounded-lg bg-muted text-foreground transition-colors hover:bg-muted/80 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <XIcon aria-hidden="true" className="size-4" />
                </DialogClose>
              </div>
              {preview("phone", "flex-1")}
            </DialogContent>
          </Dialog>
          <Button
            type="button"
            variant="outline"
            disabled={!hasChanges || isPending}
            onClick={handleDiscard}
            className="h-8 rounded-md px-3 text-[13px]"
          >
            Discard
          </Button>
          <Button
            type="button"
            disabled={!hasChanges || isPending || !isAccentValid}
            onClick={handlePublish}
            className="h-8 rounded-md px-3 text-[13px]"
          >
            {isPending ? "Publishing…" : "Publish"}
          </Button>
        </div>
      </div>

      <div className="hidden min-w-0 flex-1 lg:flex">
        <div className="sticky top-0 flex h-svh w-full flex-col px-6 py-5">
          {preview("desktop", "flex-1")}
        </div>
      </div>
    </div>
  );
}

function Card({
  titleId,
  title,
  description,
  children,
}: {
  titleId: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-3.5 rounded-lg bg-card p-4 shadow-[0_0_0_1px_rgb(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/8%)]"
    >
      <div className="flex flex-col gap-0.5">
        <h3 id={titleId} className="text-sm/5 font-medium">
          {title}
        </h3>
        <p className="text-[13px]/5 text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

function StyleOption({
  style,
  accentColor,
}: {
  style: StoreStyle;
  accentColor: string | null;
}) {
  const option = styleOptions[style];
  const contrast = accentColor ? resolveAccentContrast(accentColor) : null;
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 shadow-[0_0_0_1px_rgb(0_0_0/8%)] has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-data-checked:shadow-[inset_0_0_0_1.5px_var(--foreground)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/8%)]">
      <RadioGroupItem
        value={style}
        className="border-[1.5px] border-[#a3a3a3] after:hidden dark:border-[#5c5c5c] dark:bg-transparent data-checked:border-foreground data-checked:bg-transparent dark:data-checked:border-foreground dark:data-checked:bg-transparent [&_span_span]:bg-foreground"
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-1.5">
          <span className="text-[13px]/5 font-medium">{option.name}</span>
          {style === "plain" ? (
            <span className="inline-flex h-4.5 items-center rounded-sm bg-secondary px-1.5 text-[11px]/4.5 font-medium text-soft-foreground">
              Default
            </span>
          ) : null}
        </span>
        <span className="text-xs/4 text-muted-foreground">
          {option.description}
        </span>
      </span>
      <span
        aria-hidden="true"
        style={{
          backgroundColor: contrast?.isAccessible
            ? contrast.hex
            : defaultStoreAccent,
          color: contrast?.isAccessible
            ? contrast.foreground
            : defaultStoreAccentForeground,
        }}
        className={cn(
          "hidden h-5 shrink-0 items-center px-2 text-[11px]/5 font-medium sm:inline-flex",
          option.chipClassName,
        )}
      >
        Add
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "flex h-11 w-12 shrink-0 items-center justify-center bg-secondary text-xl/6 text-foreground sm:w-14",
          option.sampleClassName,
        )}
      >
        Aa
      </span>
    </label>
  );
}

function AccentNote({
  hex,
  accent,
  onUseSuggestion,
}: {
  hex: string;
  accent: ReturnType<typeof describeAccent>;
  onUseSuggestion: (hex: string) => void;
}) {
  if (!hex) {
    return (
      <p className="text-xs/4 text-muted-foreground">
        No accent. Buttons and the cover use neutral ink.
      </p>
    );
  }
  if (!accent) {
    return (
      <p className="text-xs/4 text-destructive">
        Enter a 6-digit hex color such as #FFC800.
      </p>
    );
  }
  const { contrast } = accent;
  if (!contrast.isAccessible) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-xs/4">
        <span className="text-destructive">
          Neither black nor white text is easy to read on {contrast.hex}.
        </span>
        {contrast.suggestion ? (
          <button
            type="button"
            onClick={() => onUseSuggestion(contrast.suggestion!)}
            className="rounded-md px-2 py-0.5 font-mono font-medium shadow-[inset_0_0_0_1px_var(--input)] transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            Use {contrast.suggestion}
          </button>
        ) : null}
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <span
        aria-hidden="true"
        style={{ backgroundColor: contrast.hex, color: contrast.foreground }}
        className="inline-flex h-5 shrink-0 items-center rounded-sm px-1.5 text-[11px]/5 font-medium shadow-[inset_0_0_0_1px_rgb(0_0_0/12%)]"
      >
        Aa
      </span>
      <p className="text-xs/4 text-muted-foreground">{accent.text}</p>
    </div>
  );
}

function ChoiceField({
  label,
  value,
  defaultLabel,
  styleName,
  description,
  changedDescription,
  onReset,
  children,
}: {
  label: string;
  value: string | null;
  defaultLabel: string;
  styleName: string;
  description: string;
  changedDescription: string | null;
  onReset: () => void;
  children: React.ReactNode;
}) {
  const isChanged = value !== null;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[13px]/5 font-medium">{label}</span>
        {isChanged ? (
          <button
            type="button"
            aria-label={`Reset ${label.toLowerCase()}`}
            onClick={onReset}
            className="rounded-sm text-xs/5 font-medium text-soft-foreground underline decoration-1 underline-offset-3 transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            Reset
          </button>
        ) : null}
      </div>
      {children}
      <p className="text-xs/4 text-muted-foreground">
        {isChanged
          ? [
              `Changed from ${styleName}’s default, ${defaultLabel}.`,
              changedDescription,
            ]
              .filter(Boolean)
              .join(" ")
          : description}
      </p>
    </div>
  );
}

function ChoiceTrigger({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <SelectTrigger
      aria-label={label}
      className="h-8 w-full rounded-md border-0 bg-card ps-2.5 pe-2.5 text-[13px] shadow-[inset_0_0_0_1px_var(--input)] dark:bg-card dark:hover:bg-card"
    >
      <SelectValue>{children}</SelectValue>
    </SelectTrigger>
  );
}

function FontSelect<Font extends string>({
  label,
  value,
  fonts,
  options,
  defaultFont,
  styleName,
  onChange,
}: {
  label: string;
  value: Font | null;
  fonts: readonly Font[];
  options: Record<
    Font,
    { name: string; kind: string; sampleClassName: string }
  >;
  defaultFont: Font;
  styleName: string;
  onChange: (value: Font | null) => void;
}) {
  const rows = [
    {
      value: defaultOption,
      name: "Style default",
      kind: `${styleName} uses ${options[defaultFont].name}`,
      sampleClassName: options[defaultFont].sampleClassName,
    },
    ...fonts.map((font) => ({ value: font as string, ...options[font] })),
  ];
  return (
    <Select
      value={value ?? defaultOption}
      onValueChange={(next) =>
        onChange(next === defaultOption ? null : (next as Font))
      }
    >
      <ChoiceTrigger label={label}>
        {value
          ? options[value].name
          : `Style default · ${options[defaultFont].name}`}
      </ChoiceTrigger>
      <SelectContent
        alignItemWithTrigger={false}
        sideOffset={4}
        className="rounded-lg dark:bg-popover"
      >
        <SelectGroup>
          {rows.map((row) => (
            <SelectItem
              key={row.value}
              value={row.value}
              label={row.name}
              className="h-10 gap-2.5 rounded-md ps-2 pe-8 data-selected:bg-secondary"
            >
              <SelectItemIcon
                className={cn(
                  "w-7 text-lg/6 text-foreground",
                  row.sampleClassName,
                )}
              >
                Aa
              </SelectItemIcon>
              <div className="flex flex-1 flex-col">
                <span className="text-[13px]/4.5 font-medium">{row.name}</span>
                <span className="text-xs/4 text-muted-foreground">
                  {row.kind}
                </span>
              </div>
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
