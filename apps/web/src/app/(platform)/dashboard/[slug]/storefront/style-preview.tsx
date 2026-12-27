"use client";

import type * as React from "react";

import {
  SegmentedControl,
  SegmentedControlItem,
} from "@skateshop/ui/components/segmented-control";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@skateshop/ui/components/select";
import { Toggle } from "@skateshop/ui/components/toggle";
import { cn } from "@skateshop/ui/lib/utils";
import { MonitorIcon, MoonIcon, SmartphoneIcon } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import type { StoreColorMode } from "@/lib/store-styles";

import { getDirection, type Locale, localeNativeNames } from "@/lib/locales";

export interface StylePreviewDraft {
  attributes: Record<string, string>;
  themeStyle: Record<string, string>;
}

type PreviewDevice = "desktop" | "phone";
type PreviewTheme = "light" | "dark";

export interface PreviewSettings {
  device: PreviewDevice;
  theme: PreviewTheme;
  isThemeLocked: boolean;
  locale: Locale;
  locales: Locale[];
  onDeviceChange: (device: PreviewDevice) => void;
  onThemeChange: (theme: PreviewTheme) => void;
  onLocaleChange: (locale: Locale) => void;
}

const deviceWidths: Record<PreviewDevice, number> = {
  desktop: 1440,
  phone: 390,
};

const accentProperties = [
  "--store-accent",
  "--store-accent-foreground",
  "--store-accent-edge-light",
  "--store-accent-edge-dark",
  "--store-cover-body",
  "--store-header-muted",
  "--store-header-hover",
];

export function usePreviewSettings({
  colorMode,
  defaultLocale,
  locales,
  initialDevice = "desktop",
}: {
  colorMode: StoreColorMode;
  defaultLocale: Locale;
  locales: Locale[];
  initialDevice?: PreviewDevice;
}): PreviewSettings {
  const [device, setDevice] = useState<PreviewDevice>(initialDevice);
  const systemTheme = useSyncExternalStore(
    subscribeToSystemTheme,
    getSystemTheme,
    getServerTheme,
  );
  const [chosenTheme, setChosenTheme] = useState<PreviewTheme | null>(null);
  const [locale, setLocale] = useState<Locale>(defaultLocale);
  return {
    device,
    theme: colorMode === "system" ? (chosenTheme ?? systemTheme) : colorMode,
    isThemeLocked: colorMode !== "system",
    locale,
    locales,
    onDeviceChange: setDevice,
    onThemeChange: setChosenTheme,
    onLocaleChange: setLocale,
  };
}

const darkSchemeQuery = "(prefers-color-scheme: dark)";

function subscribeToSystemTheme(onChange: () => void) {
  const query = window.matchMedia(darkSchemeQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function getSystemTheme(): PreviewTheme {
  return window.matchMedia(darkSchemeQuery).matches ? "dark" : "light";
}

function getServerTheme(): PreviewTheme {
  return "light";
}

export function PreviewControls({ settings }: { settings: PreviewSettings }) {
  return (
    <>
      <SegmentedControl
        aria-label="Preview size"
        value={settings.device}
        onValueChange={(value) =>
          settings.onDeviceChange(value as PreviewDevice)
        }
      >
        <SegmentedControlItem value="desktop" className="px-2">
          <MonitorIcon aria-hidden="true" className="size-4" />
          <span className="sr-only">Desktop</span>
        </SegmentedControlItem>
        <SegmentedControlItem value="phone" className="px-2">
          <SmartphoneIcon aria-hidden="true" className="size-4" />
          <span className="sr-only">Phone</span>
        </SegmentedControlItem>
      </SegmentedControl>
      <Toggle
        aria-label="Dark preview"
        title={
          settings.isThemeLocked
            ? `The store always shows its ${settings.theme} theme`
            : undefined
        }
        pressed={settings.theme === "dark"}
        disabled={settings.isThemeLocked}
        onPressedChange={(isPressed) =>
          settings.onThemeChange(isPressed ? "dark" : "light")
        }
        className="size-8 min-w-8 rounded-md px-0 text-soft-foreground aria-pressed:bg-secondary aria-pressed:text-foreground"
      >
        <MoonIcon aria-hidden="true" className="size-4" />
      </Toggle>
      {settings.locales.length > 1 ? (
        <Select
          value={settings.locale}
          onValueChange={(value) => {
            if (value) settings.onLocaleChange(value);
          }}
        >
          <SelectTrigger
            aria-label="Preview language"
            size="sm"
            className="h-8 gap-2 rounded-md border-0 bg-transparent ps-2.5 text-[13px] hover:bg-secondary dark:bg-transparent dark:hover:bg-secondary"
          >
            <SelectValue>
              <span lang={settings.locale} dir={getDirection(settings.locale)}>
                {localeNativeNames[settings.locale]}
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false} className="rounded-lg">
            <SelectGroup>
              {settings.locales.map((locale) => (
                <SelectItem
                  key={locale}
                  value={locale}
                  label={localeNativeNames[locale]}
                  lang={locale}
                  className="h-8 rounded-md text-[13px]"
                >
                  {localeNativeNames[locale]}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      ) : null}
    </>
  );
}

interface ShownFrame {
  id: number;
  key: string;
  src: string;
  root: HTMLElement | null;
  hasLoaded: boolean;
}

interface StorePreviewProps {
  storePath: string;
  defaultLocale: Locale;
  settings: PreviewSettings;
  draft?: StylePreviewDraft;
  reloadKey?: number;
  className?: string;
  children?: React.ReactNode;
}

export function StorePreview({
  storePath,
  defaultLocale,
  settings,
  draft,
  reloadKey = 0,
  className,
  children,
}: StorePreviewProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const { device, theme, locale } = settings;
  const src = getPreviewSrc(storePath, defaultLocale, locale);
  const frameKey = `${src}#${reloadKey}`;
  const [shown, setShown] = useState<ShownFrame>({
    id: 0,
    key: frameKey,
    src,
    root: null,
    hasLoaded: false,
  });
  const pending =
    frameKey === shown.key ? null : { id: shown.id + 1, key: frameKey, src };
  const root = shown.root;

  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setStage({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!root) return;
    applyDraft(root, draft, theme);
    // The store's own theme script can rewrite the root after it loads.
    const observer = new MutationObserver(() => applyDraft(root, draft, theme));
    observer.observe(root, { attributes: true });
    return () => observer.disconnect();
  }, [root, draft, theme]);

  const frameWidth = deviceWidths[device];
  const scale = stage.width > 0 ? Math.min(1, stage.width / frameWidth) : 0;
  const frameHeight = scale > 0 ? stage.height / scale : 0;
  const frames = pending ? [shown, pending] : [shown];

  if (scale === 0 && (pending || shown.src !== src || shown.hasLoaded)) {
    setShown({
      id: shown.id + 1,
      key: frameKey,
      src,
      root: null,
      hasLoaded: false,
    });
  }

  function handleLoad(id: number, frame: HTMLIFrameElement) {
    const loadedRoot = getStoreRoot(frame);
    if (loadedRoot) forwardEscape(frame, loadedRoot);
    if (id === shown.id) {
      const loadedLocale = settings.locales.find(
        (item) => item === loadedRoot?.lang,
      );
      const isOtherLocale =
        !pending && loadedLocale !== undefined && loadedLocale !== locale;
      const key = isOtherLocale
        ? `${getPreviewSrc(storePath, defaultLocale, loadedLocale)}#${reloadKey}`
        : shown.key;
      if (loadedRoot) applyDraftAtOnce(loadedRoot, draft, theme);
      setShown((current) =>
        current.id === id
          ? { ...current, key, root: loadedRoot, hasLoaded: true }
          : current,
      );
      if (isOtherLocale) settings.onLocaleChange(loadedLocale);
      return;
    }
    if (id !== pending?.id) return;
    if (loadedRoot) applyDraftAtOnce(loadedRoot, draft, theme);
    setShown({ ...pending, root: loadedRoot, hasLoaded: true });
  }

  return (
    <div className={cn("flex min-h-0 flex-col gap-3", className)}>
      {children}
      <div
        ref={stageRef}
        aria-busy={pending ? true : undefined}
        className="relative min-h-0 flex-1"
      >
        <div
          className={cn(
            "absolute top-0 left-1/2 overflow-clip rounded-lg shadow-[0_0_0_1px_oklch(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_oklch(1_0_0/8%)]",
            theme === "dark" ? "bg-zinc-950" : "bg-white",
          )}
          style={{
            width: frameWidth * scale,
            height: stage.height,
            transform: "translateX(-50%)",
          }}
        >
          {scale > 0
            ? frames.map((frame) => (
                // oxlint-disable-next-line react/iframe-missing-sandbox -- The editor writes the draft into this same-origin store page, which needs its scripts.
                <iframe
                  key={frame.id}
                  src={frame.src}
                  title={
                    frame === pending
                      ? "Loading store preview"
                      : "Store preview"
                  }
                  onLoad={(event) => handleLoad(frame.id, event.currentTarget)}
                  className={cn(
                    "absolute top-0 left-0 origin-top-left border-0",
                    (frame === pending || !shown.hasLoaded) && "invisible",
                  )}
                  style={{
                    width: frameWidth,
                    height: frameHeight,
                    transform: `scale(${scale})`,
                  }}
                />
              ))
            : null}
        </div>
      </div>
    </div>
  );
}

function getPreviewSrc(
  storePath: string,
  defaultLocale: Locale,
  locale: Locale,
) {
  return locale === defaultLocale ? storePath : `${storePath}/${locale}`;
}

function forwardEscape(frame: HTMLIFrameElement, root: HTMLElement) {
  // Keys pressed in the frame never reach the dashboard. The window hears
  // them after the store's own popups, which mark an Escape they used.
  root.ownerDocument.defaultView?.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) {
      return;
    }
    frame.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        code: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    );
  });
}

function getStoreRoot(frame: HTMLIFrameElement | null) {
  try {
    const root = frame?.contentDocument?.documentElement;
    return root?.dataset.surface === "store" ? root : null;
  } catch {
    return null;
  }
}

function applyDraftAtOnce(
  root: HTMLElement,
  draft: StylePreviewDraft | undefined,
  theme: PreviewTheme,
) {
  const pause = root.ownerDocument.createElement("style");
  pause.textContent = "*,*::before,*::after{transition:none!important}";
  root.ownerDocument.head.append(pause);
  applyDraft(root, draft, theme);
  // Reading a style applies the draft before the store's transitions return.
  getComputedStyle(root).getPropertyValue("color");
  pause.remove();
}

function applyDraft(
  root: HTMLElement,
  draft: StylePreviewDraft | undefined,
  theme: PreviewTheme,
) {
  if (draft) {
    for (const [name, value] of Object.entries(draft.attributes)) {
      if (root.getAttribute(name) !== value) root.setAttribute(name, value);
    }
    for (const name of accentProperties) {
      const value = draft.themeStyle[name] ?? "";
      if (root.style.getPropertyValue(name) !== value) {
        if (value) root.style.setProperty(name, value);
        else root.style.removeProperty(name);
      }
    }
  }
  const otherTheme = theme === "dark" ? "light" : "dark";
  if (!root.classList.contains(theme)) root.classList.add(theme);
  if (root.classList.contains(otherTheme)) root.classList.remove(otherTheme);
  if (root.style.colorScheme !== theme) root.style.colorScheme = theme;
}
