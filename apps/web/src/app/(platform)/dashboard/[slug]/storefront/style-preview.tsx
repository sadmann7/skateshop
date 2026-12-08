"use client";

import {
  SegmentedControl,
  SegmentedControlItem,
} from "@skateshop/ui/components/segmented-control";
import { cn } from "@skateshop/ui/lib/utils";
import { useEffect, useRef, useState } from "react";

import type { Locale } from "@/lib/locales";
import type { StoreColorMode } from "@/lib/store-styles";

export interface StylePreviewDraft {
  attributes: Record<string, string>;
  themeStyle: Record<string, string>;
}

interface StylePreviewProps {
  storePath: string;
  defaultLocale: Locale;
  locales: Locale[];
  draft: StylePreviewDraft;
  isPublished: boolean;
  colorMode: StoreColorMode;
  initialDevice?: PreviewDevice;
  className?: string;
}

type PreviewDevice = "desktop" | "phone";
type PreviewTheme = "light" | "dark";

const deviceWidths: Record<PreviewDevice, number> = {
  desktop: 1440,
  phone: 390,
};

const accentProperties = [
  "--store-accent",
  "--store-accent-foreground",
  "--store-accent-edge-light",
  "--store-accent-edge-dark",
];

function getStoreRoot(frame: HTMLIFrameElement | null) {
  try {
    const root = frame?.contentDocument?.documentElement;
    return root?.dataset.surface === "store" ? root : null;
  } catch {
    return null;
  }
}

function applyDraft(
  root: HTMLElement,
  draft: StylePreviewDraft,
  theme: PreviewTheme,
) {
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
  const otherTheme = theme === "dark" ? "light" : "dark";
  if (!root.classList.contains(theme)) root.classList.add(theme);
  if (root.classList.contains(otherTheme)) root.classList.remove(otherTheme);
  if (root.style.colorScheme !== theme) root.style.colorScheme = theme;
}

export function StylePreview({
  storePath,
  defaultLocale,
  locales,
  draft,
  isPublished,
  colorMode,
  initialDevice = "desktop",
  className,
}: StylePreviewProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [device, setDevice] = useState<PreviewDevice>(initialDevice);
  const [chosenTheme, setChosenTheme] = useState<PreviewTheme>("light");
  const theme = colorMode === "system" ? chosenTheme : colorMode;
  const [locale, setLocale] = useState<Locale>(defaultLocale);
  const [stage, setStage] = useState({ width: 0, height: 0 });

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

  const [root, setRoot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!root) return;
    applyDraft(root, draft, theme);
    // The store's own theme script can rewrite the root after it loads.
    const observer = new MutationObserver(() => applyDraft(root, draft, theme));
    observer.observe(root, { attributes: true });
    return () => observer.disconnect();
  }, [root, draft, theme]);

  const src = locale === defaultLocale ? storePath : `${storePath}/${locale}`;
  const frameWidth = deviceWidths[device];
  const scale = stage.width > 0 ? Math.min(1, stage.width / frameWidth) : 0;
  const frameHeight = scale > 0 ? stage.height / scale : 0;

  return (
    <div className={cn("flex min-h-0 flex-col gap-4", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={cn(
              "size-2 rounded-full",
              isPublished ? "bg-success" : "bg-warning",
            )}
          />
          <span className="text-[13px]/5 whitespace-pre text-soft-foreground">
            {isPublished ? "Published" : "Not published"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            aria-label="Preview size"
            value={device}
            onValueChange={(value) => setDevice(value as PreviewDevice)}
          >
            <SegmentedControlItem value="desktop">Desktop</SegmentedControlItem>
            <SegmentedControlItem value="phone">Phone</SegmentedControlItem>
          </SegmentedControl>
          <SegmentedControl
            aria-label="Preview theme"
            value={theme}
            disabled={colorMode !== "system"}
            onValueChange={(value) => setChosenTheme(value as PreviewTheme)}
          >
            <SegmentedControlItem value="light">Light</SegmentedControlItem>
            <SegmentedControlItem value="dark">Dark</SegmentedControlItem>
          </SegmentedControl>
          {locales.length > 1 ? (
            <SegmentedControl
              aria-label="Preview language"
              value={locale}
              onValueChange={(value) => setLocale(value as Locale)}
            >
              {locales.map((item) => (
                <SegmentedControlItem key={item} value={item}>
                  {item.toUpperCase()}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          ) : null}
        </div>
      </div>
      <div ref={stageRef} className="relative min-h-0 flex-1">
        <div
          className="absolute top-0 left-1/2 overflow-clip rounded-lg bg-white shadow-[0_0_0_1px_rgb(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/8%)]"
          style={{
            width: frameWidth * scale,
            height: stage.height,
            transform: "translateX(-50%)",
          }}
        >
          {scale > 0 ? (
            // oxlint-disable-next-line react/iframe-missing-sandbox -- The editor writes the draft into this same-origin store page, which needs its scripts.
            <iframe
              key={src}
              src={src}
              title="Store preview"
              onLoad={(event) => setRoot(getStoreRoot(event.currentTarget))}
              className="origin-top-left border-0"
              style={{
                width: frameWidth,
                height: frameHeight,
                transform: `scale(${scale})`,
              }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
