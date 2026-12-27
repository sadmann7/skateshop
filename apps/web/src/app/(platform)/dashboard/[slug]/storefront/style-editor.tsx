"use client";

import type * as React from "react";

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@skateshop/ui/components/alert-dialog";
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
import { CheckIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState, useTransition } from "react";

import type { Locale } from "@/lib/locales";

import { useLeaveGuard } from "@/hooks/use-leave-guard";
import {
  baseSwatchClassName,
  defaultStoreAccent,
  describeAccent,
  getBaseColorHex,
  getBaseColorTones,
  getStoreThemeStyle,
  hasStoreAccent,
  normalizeHexColor,
  resolveAccentContrast,
} from "@/lib/store-branding";
import {
  followsStoreStyle,
  getStoreStyleAttributes,
  isStoreBaseColor,
  normalizeStoreStyle,
  resolveStoreStyle,
  storeAccentStrengths,
  type StoreBaseColor,
  storeBaseColors,
  storeBodyFonts,
  storeColorModes,
  storeHeadingFonts,
  type StoreStyle,
  storeStyleDefaults,
  type StoreStyleOverrideKey,
  storeStyleOverrideKeys,
  storeStyles,
} from "@/lib/store-styles";

import { publishStoreStyleAction, type StyleSaveInput } from "./actions";
import { EditorBarActions, EditorBarPreview } from "./editor-frame";
import { PublishControls } from "./publish-controls";
import {
  bodyFontOptions,
  colorModeOptions,
  headingFontOptions,
  strengthOptions,
  styleOptions,
} from "./style-options";
import {
  PreviewControls,
  StorePreview,
  usePreviewSettings,
} from "./style-preview";

interface StyleEditorProps {
  slug: string;
  storePath: string;
  defaultLocale: Locale;
  locales: Locale[];
  initialValues: StyleSaveInput;
}

const overrideLabels: Record<StoreStyleOverrideKey, string> = {
  accentStrength: "Accent strength",
  headingFont: "Heading font",
  bodyFont: "Body font",
};

function countChanges(draft: StyleSaveInput, saved: StyleSaveInput) {
  const next = normalizeStoreStyle(draft);
  const current = normalizeStoreStyle(saved);
  return (Object.keys(current) as (keyof StyleSaveInput)[]).filter(
    (key) =>
      next[key] !== current[key] &&
      (key !== "accentColor" || next.baseColor === current.baseColor),
  ).length;
}

function getCustomHex({ accentColor, baseColor }: StyleSaveInput) {
  return baseColor ? "" : (accentColor ?? "");
}

function describePicks(
  settings: StyleSaveInput,
): Record<StoreStyleOverrideKey, string> {
  const resolved = resolveStoreStyle(settings);
  return {
    accentStrength: strengthOptions[resolved.accentStrength],
    headingFont: headingFontOptions[resolved.headingFont].name,
    bodyFont: bodyFontOptions[resolved.bodyFont].name,
  };
}

function describeAccentHex(hex: string) {
  const contrast = resolveAccentContrast(hex);
  if (!contrast) return null;
  return { contrast, text: describeAccent(contrast) };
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
  const [saved, setSaved] = useState(() => normalizeStoreStyle(initialValues));
  const [draft, setDraft] = useState(saved);
  const [hexInput, setHexInput] = useState(getCustomHex(initialValues));
  const [error, setError] = useState("");
  const [pendingStyle, setPendingStyle] = useState<StoreStyle | null>(null);

  const trimmedHex = hexInput.trim();
  const accent = trimmedHex ? describeAccentHex(trimmedHex) : null;
  const isAccentValid = !trimmedHex || Boolean(accent?.contrast.isAccessible);
  const isHexPending =
    (normalizeHexColor(trimmedHex) ?? trimmedHex) !== getCustomHex(draft);
  const changeCount =
    countChanges(draft, saved) +
    (isHexPending &&
    draft.accentColor === saved.accentColor &&
    draft.baseColor === saved.baseColor
      ? 1
      : 0);
  const hasChanges = changeCount > 0;
  const selectedAccent = draft.baseColor ?? (trimmedHex ? null : "none");
  const defaults = storeStyleDefaults[draft.style];
  const styleName = styleOptions[draft.style].name;

  const previewSettings = usePreviewSettings({
    colorMode: draft.colorMode,
    defaultLocale,
    locales,
  });
  const phoneSettings = usePreviewSettings({
    colorMode: draft.colorMode,
    defaultLocale,
    locales,
    initialDevice: "phone",
  });

  useLeaveGuard(hasChanges);

  const previewDraft = useMemo(
    () => ({
      attributes: getStoreStyleAttributes(
        resolveStoreStyle(draft),
        hasStoreAccent(draft.accentColor),
      ),
      themeStyle: getStoreThemeStyle(draft.accentColor, draft.baseColor),
    }),
    [draft],
  );

  function update(patch: Partial<StyleSaveInput>) {
    setDraft((current) => ({ ...current, ...patch }));
    setError("");
  }

  function pick<Key extends StoreStyleOverrideKey>(
    key: Key,
    value: NonNullable<StyleSaveInput[Key]>,
  ) {
    update({ [key]: value === defaults[key] ? null : value });
  }

  function requestStyle(style: StoreStyle) {
    if (style === draft.style) return;
    const switched = normalizeStoreStyle({ ...draft, style });
    const isKeepingAny = storeStyleOverrideKeys.some(
      (key) => switched[key] !== null,
    );
    if (isKeepingAny) setPendingStyle(style);
    else update(switched);
  }

  function switchStyle(style: StoreStyle, isKeepingChanges: boolean) {
    const next: StyleSaveInput = isKeepingChanges
      ? { ...draft, style }
      : {
          ...draft,
          style,
          accentStrength: null,
          headingFont: null,
          bodyFont: null,
        };
    update(normalizeStoreStyle(next));
    setPendingStyle(null);
  }

  function updateHex(value: string) {
    setHexInput(value);
    setError("");
    const trimmed = value.trim();
    if (!trimmed) {
      if (!draft.baseColor) update({ accentColor: null });
      return;
    }
    const contrast = resolveAccentContrast(trimmed);
    if (contrast?.isAccessible) {
      update({ accentColor: contrast.hex, baseColor: null });
    }
  }

  function pickBaseColor(baseColor: StoreBaseColor | null) {
    setHexInput("");
    update({
      accentColor: baseColor && getBaseColorHex(baseColor),
      baseColor,
    });
  }

  function handleDiscard() {
    setDraft(saved);
    setHexInput(getCustomHex(saved));
    setError("");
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
        result = await publishStoreStyleAction(
          slug,
          normalizeStoreStyle(draft),
        );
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
      router.refresh();
    });
  }

  return (
    <div className="flex min-w-0 flex-1">
      <EditorBarPreview>
        <PreviewControls settings={previewSettings} />
      </EditorBarPreview>
      <EditorBarActions>
        <PublishControls
          changeCount={changeCount}
          isPending={isPending}
          isPublishDisabled={!isAccentValid}
          onDiscard={handleDiscard}
          onPublish={handlePublish}
        >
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
              <StorePreview
                storePath={storePath}
                defaultLocale={defaultLocale}
                settings={phoneSettings}
                draft={previewDraft}
                className="flex-1"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <PreviewControls settings={phoneSettings} />
                </div>
              </StorePreview>
            </DialogContent>
          </Dialog>
        </PublishControls>
      </EditorBarActions>

      <div className="flex w-full min-w-0 flex-col border-border lg:w-95 lg:shrink-0 lg:border-e lg:bg-card">
        <p
          role="alert"
          className="mx-4 mt-3 rounded-md bg-destructive/10 px-3 py-2 text-xs/4 text-destructive empty:hidden lg:mx-5"
        >
          {error}
        </p>
        <h1 className="sr-only">Style</h1>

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
                  requestStyle(value as StoreStyle);
                }
              }}
              className="gap-2"
            >
              {storeStyles.map((style) => (
                <StyleOption
                  key={style}
                  style={style}
                  accentColor={draft.accentColor}
                  baseColor={draft.baseColor}
                />
              ))}
            </RadioGroup>
          </Card>

          <Card
            titleId={`${id}-accent`}
            title="Accent"
            description="A base color tones the whole store. A custom color fills the cover, buttons and stock badges."
          >
            <RadioGroup
              aria-labelledby={`${id}-accent`}
              value={selectedAccent}
              onValueChange={(value) =>
                pickBaseColor(isStoreBaseColor(value) ? value : null)
              }
              className="grid grid-cols-4 gap-1.5"
            >
              {([...storeBaseColors, "none"] as const).map((option) => (
                <label
                  key={option}
                  style={
                    option === "none" ? undefined : getBaseColorTones(option)
                  }
                  className="relative flex cursor-pointer flex-col items-center gap-1 rounded-md py-2 text-xs/4 text-muted-foreground capitalize shadow-[0_0_0_1px_oklch(0_0_0/8%)] has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-data-checked:font-medium has-data-checked:text-foreground has-data-checked:shadow-[inset_0_0_0_1.5px_var(--foreground)] dark:not-has-data-checked:shadow-[inset_0_0_0_1px_oklch(1_0_0/8%)]"
                >
                  <RadioGroupItem
                    value={option}
                    className="absolute inset-0 aspect-auto size-auto border-0 opacity-0 after:hidden"
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-6 items-center justify-center",
                      option === "none"
                        ? "rounded-full border border-dashed border-muted-foreground"
                        : [
                            "text-(--tone-50) dark:text-(--tone-900)",
                            baseSwatchClassName,
                          ],
                    )}
                  >
                    {option === selectedAccent ? (
                      <CheckIcon className="size-3.5" />
                    ) : null}
                  </span>
                  {option}
                </label>
              ))}
            </RadioGroup>
            <div className="flex items-center justify-between gap-2.5">
              <span className="text-[13px]/5 font-medium">Custom color</span>
              <Input
                aria-label="Custom color hex"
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
              baseColor={draft.baseColor}
              accent={accent}
              onUseSuggestion={updateHex}
            />

            <ChoiceField
              label="Strength"
              isChanged={!followsStoreStyle(draft, "accentStrength")}
              defaultLabel={strengthOptions[defaults.accentStrength]}
              styleName={styleName}
              onReset={() => update({ accentStrength: null })}
            >
              {(hintId) => (
                <Select
                  value={draft.accentStrength ?? defaults.accentStrength}
                  onValueChange={(value) => {
                    if (value) {
                      pick(
                        "accentStrength",
                        value as NonNullable<StyleSaveInput["accentStrength"]>,
                      );
                    }
                  }}
                >
                  <ChoiceTrigger label="Strength" describedBy={hintId}>
                    {
                      strengthOptions[
                        draft.accentStrength ?? defaults.accentStrength
                      ]
                    }
                  </ChoiceTrigger>
                  <SelectContent
                    alignItemWithTrigger={false}
                    className="rounded-lg"
                  >
                    <SelectGroup>
                      {storeAccentStrengths.map((strength) => (
                        <SelectItem
                          key={strength}
                          value={strength}
                          label={strengthOptions[strength]}
                          className="h-8 gap-2 rounded-md"
                        >
                          <span className="flex-1">
                            {strengthOptions[strength]}
                          </span>
                          {strength === defaults.accentStrength ? (
                            <StyleTag styleName={styleName} />
                          ) : null}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              )}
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
                description="Store name, cover and section headings."
                isChanged={!followsStoreStyle(draft, "headingFont")}
                defaultLabel={headingFontOptions[defaults.headingFont].name}
                styleName={styleName}
                onReset={() => update({ headingFont: null })}
              >
                {(hintId) => (
                  <FontSelect
                    label="Heading font"
                    value={draft.headingFont ?? defaults.headingFont}
                    fonts={storeHeadingFonts}
                    options={headingFontOptions}
                    defaultFont={defaults.headingFont}
                    styleName={styleName}
                    describedBy={hintId}
                    onChange={(headingFont) => pick("headingFont", headingFont)}
                  />
                )}
              </ChoiceField>
              <ChoiceField
                label="Body font"
                description="Product names, prices and text."
                isChanged={!followsStoreStyle(draft, "bodyFont")}
                defaultLabel={bodyFontOptions[defaults.bodyFont].name}
                styleName={styleName}
                onReset={() => update({ bodyFont: null })}
              >
                {(hintId) => (
                  <FontSelect
                    label="Body font"
                    value={draft.bodyFont ?? defaults.bodyFont}
                    fonts={storeBodyFonts}
                    options={bodyFontOptions}
                    defaultFont={defaults.bodyFont}
                    styleName={styleName}
                    describedBy={hintId}
                    onChange={(bodyFont) => pick("bodyFont", bodyFont)}
                  />
                )}
              </ChoiceField>
            </div>
            <p className="text-xs/4 text-muted-foreground">
              Archivo is for headings only. Arabic always uses IBM Plex Sans
              Arabic for both.
            </p>
          </Card>

          <Card
            titleId={`${id}-appearance`}
            title="Appearance"
            description="Which theme buyers see."
          >
            <div className="flex flex-col gap-1.5">
              <SegmentedControl
                aria-labelledby={`${id}-appearance`}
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
      </div>

      <SwitchStyleDialog
        draft={draft}
        style={pendingStyle}
        onCancel={() => setPendingStyle(null)}
        onSwitch={switchStyle}
      />

      <div className="hidden min-w-0 flex-1 lg:flex">
        <div className="sticky top-14 flex h-[calc(100svh-3.5rem)] w-full flex-col p-5">
          <StorePreview
            storePath={storePath}
            defaultLocale={defaultLocale}
            settings={previewSettings}
            draft={previewDraft}
            className="flex-1"
          />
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
      className="flex flex-col gap-3.5 rounded-lg bg-card p-4 shadow-[0_0_0_1px_oklch(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_oklch(1_0_0/8%)]"
    >
      <div className="flex flex-col gap-0.5">
        <h2 id={titleId} className="text-sm/5 font-medium">
          {title}
        </h2>
        <p className="text-[13px]/5 text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

function StyleOption({
  style,
  accentColor,
  baseColor,
}: {
  style: StoreStyle;
  accentColor: string | null;
  baseColor: StoreBaseColor | null;
}) {
  const option = styleOptions[style];
  const contrast = accentColor ? resolveAccentContrast(accentColor) : null;
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 shadow-[0_0_0_1px_oklch(0_0_0/8%)] has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-data-checked:shadow-[inset_0_0_0_1.5px_var(--foreground)] dark:not-has-data-checked:shadow-[inset_0_0_0_1px_oklch(1_0_0/8%)]">
      <RadioGroupItem
        value={style}
        className="border-[1.5px] border-[oklch(0.715_0_0)] after:hidden dark:border-[oklch(0.475_0_0)] dark:bg-transparent data-checked:border-foreground data-checked:bg-transparent dark:data-checked:border-foreground dark:data-checked:bg-transparent [&_span_span]:bg-foreground forced-colors:[&_span_span]:bg-[CanvasText]"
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
        className={cn(
          "flex h-12 w-14 shrink-0 flex-col items-center justify-center gap-1 bg-secondary text-foreground",
          option.sampleClassName,
        )}
      >
        <span className="text-xl/6">Aa</span>
        <span
          style={
            baseColor
              ? getBaseColorTones(baseColor)
              : {
                  backgroundColor: contrast?.isAccessible
                    ? contrast.hex
                    : defaultStoreAccent,
                }
          }
          className={cn(
            baseColor && "bg-(--tone-900) dark:bg-(--tone-200)",
            "h-1.5 w-7 shadow-[inset_0_0_0_1px_oklch(0_0_0/12%)]",
            option.swatchClassName,
          )}
        />
      </span>
    </label>
  );
}

function AccentNote({
  hex,
  baseColor,
  accent,
  onUseSuggestion,
}: {
  hex: string;
  baseColor: StoreBaseColor | null;
  accent: ReturnType<typeof describeAccentHex>;
  onUseSuggestion: (hex: string) => void;
}) {
  if (!hex) {
    if (baseColor) return null;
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
        className="inline-flex h-5 shrink-0 items-center rounded-sm px-1.5 text-[11px]/5 font-medium shadow-[inset_0_0_0_1px_oklch(0_0_0/12%)]"
      >
        Aa
      </span>
      <p className="text-xs/4 text-muted-foreground">{accent.text}</p>
    </div>
  );
}

function ChoiceField({
  label,
  description,
  isChanged,
  defaultLabel,
  styleName,
  onReset,
  children,
}: {
  label: string;
  description?: string;
  isChanged: boolean;
  defaultLabel: string;
  styleName: string;
  onReset: () => void;
  children: (hintId: string) => React.ReactNode;
}) {
  const fieldRef = useRef<HTMLDivElement>(null);
  const hintId = useId();
  return (
    <div ref={fieldRef} className="flex flex-col gap-1.5">
      <div className="flex flex-col">
        <span className="text-[13px]/5 font-medium">{label}</span>
        {description ? (
          <span className="text-xs/4 text-muted-foreground">{description}</span>
        ) : null}
      </div>
      {children(hintId)}
      {isChanged ? (
        <p className="flex flex-wrap items-center gap-x-1.5 text-xs/4 text-muted-foreground">
          <span
            aria-hidden="true"
            className="size-1.5 shrink-0 rounded-full bg-warning"
          />
          <span id={hintId}>
            Changed from the {styleName} style ({defaultLabel})
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            aria-label={`Reset ${label.toLowerCase()} to the ${styleName} style`}
            onClick={() => {
              onReset();
              fieldRef.current
                ?.querySelector<HTMLElement>('[role="combobox"]')
                ?.focus();
            }}
            className="rounded-sm font-medium text-soft-foreground underline decoration-1 underline-offset-3 transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            Reset
          </button>
        </p>
      ) : (
        <p id={hintId} className="text-xs/4 text-muted-foreground">
          From the {styleName} style
        </p>
      )}
    </div>
  );
}

function StyleTag({ styleName }: { styleName: string }) {
  return (
    <span className="inline-flex h-4.5 shrink-0 items-center rounded-sm bg-secondary px-1.5 text-[11px]/4.5 font-medium text-soft-foreground">
      {styleName} style
    </span>
  );
}

function SwitchStyleDialog({
  draft,
  style,
  onCancel,
  onSwitch,
}: {
  draft: StyleSaveInput;
  style: StoreStyle | null;
  onCancel: () => void;
  onSwitch: (style: StoreStyle, isKeepingChanges: boolean) => void;
}) {
  const [lastStyle, setLastStyle] = useState(style);
  if (style !== null && style !== lastStyle) setLastStyle(style);
  const shownStyle = style ?? lastStyle;
  if (!shownStyle) return null;

  const styleName = styleOptions[shownStyle].name;
  const switched = normalizeStoreStyle({ ...draft, style: shownStyle });
  const picks = describePicks(switched);
  const rows = storeStyleOverrideKeys.map((key) => {
    const isKept = !followsStoreStyle(switched, key);
    return {
      key,
      isKept,
      text: isKept
        ? `${overrideLabels[key]} stays ${picks[key]} (your change)`
        : `${overrideLabels[key]} follows ${styleName}: ${picks[key]}`,
    };
  });

  return (
    <AlertDialog
      open={style !== null}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <AlertDialogBackdrop />
      <AlertDialogContent>
        <div className="flex flex-col gap-1.5">
          <AlertDialogTitle>Switch to the {styleName} style?</AlertDialogTitle>
          <AlertDialogDescription>
            Settings that follow the style change with it. Your changes stay
            unless you reset them too.
          </AlertDialogDescription>
        </div>
        <ul className="flex flex-col gap-2 text-[13px]/5">
          {rows.map((row) => (
            <li key={row.key} className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className={cn(
                  "mt-1.75 size-1.5 shrink-0 rounded-full",
                  row.isKept ? "bg-warning" : "bg-muted-foreground/50",
                )}
              />
              {row.text}
            </li>
          ))}
        </ul>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <AlertDialogClose render={<Button type="button" variant="outline" />}>
            Cancel
          </AlertDialogClose>
          <Button
            type="button"
            variant="outline"
            onClick={() => onSwitch(shownStyle, false)}
          >
            Reset my changes too
          </Button>
          <Button type="button" onClick={() => onSwitch(shownStyle, true)}>
            Switch
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ChoiceTrigger({
  label,
  describedBy,
  children,
}: {
  label: string;
  describedBy: string;
  children: React.ReactNode;
}) {
  return (
    <SelectTrigger
      aria-label={label}
      aria-describedby={describedBy}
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
  describedBy,
  onChange,
}: {
  label: string;
  value: Font;
  fonts: readonly Font[];
  options: Record<
    Font,
    { name: string; kind: string; sampleClassName: string }
  >;
  defaultFont: Font;
  styleName: string;
  describedBy: string;
  onChange: (value: Font) => void;
}) {
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next);
      }}
    >
      <ChoiceTrigger label={label} describedBy={describedBy}>
        {options[value].name}
      </ChoiceTrigger>
      <SelectContent
        alignItemWithTrigger={false}
        sideOffset={4}
        className="rounded-lg dark:bg-popover"
      >
        <SelectGroup>
          {fonts.map((font) => (
            <SelectItem
              key={font}
              value={font}
              label={options[font].name}
              className="h-10 gap-2.5 rounded-md ps-2 pe-8 data-selected:bg-secondary"
            >
              <SelectItemIcon
                className={cn(
                  "w-7 text-lg/6 text-foreground",
                  options[font].sampleClassName,
                )}
              >
                Aa
              </SelectItemIcon>
              <div className="flex flex-1 flex-col">
                <span className="text-[13px]/4.5 font-medium">
                  {options[font].name}
                </span>
                <span className="text-xs/4 text-muted-foreground">
                  {options[font].kind}
                </span>
              </div>
              {font === defaultFont ? <StyleTag styleName={styleName} /> : null}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
