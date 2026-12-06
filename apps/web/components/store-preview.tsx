"use client";

import {
  RadioGroup,
  RadioGroupItem,
} from "@skateshop/ui/components/radio-group";
import { useEffect, useState } from "react";

export interface StorePreviewView {
  id: string;
  slug: string;
  name: string;
  locale: string;
  languageName: string;
  dir: "ltr" | "rtl";
  fontFamily?: string;
  host: string;
  path: string;
  href: string;
  products: { id: string; name: string; price: string }[];
}

const interval = 3200;

export function StorePreview({ views }: { views: StorePreviewView[] }) {
  const [index, setIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  useEffect(() => {
    if (isHovered || hasInteracted || views.length < 2) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let id: number | undefined;
    function sync() {
      window.clearInterval(id);
      id = reducedMotion.matches
        ? undefined
        : window.setInterval(
            () => setIndex((current) => (current + 1) % views.length),
            interval,
          );
    }

    sync();
    reducedMotion.addEventListener("change", sync);
    return () => {
      reducedMotion.removeEventListener("change", sync);
      window.clearInterval(id);
    };
  }, [isHovered, hasInteracted, views.length]);

  const view = views[index];
  if (!view) return null;

  const groups = new Map<string, (StorePreviewView & { index: number })[]>();
  views.forEach((item, itemIndex) => {
    groups.set(item.slug, [
      ...(groups.get(item.slug) ?? []),
      { ...item, index: itemIndex },
    ]);
  });

  return (
    <div
      className="flex flex-col gap-4"
      onPointerEnter={() => setIsHovered(true)}
      onPointerLeave={() => setIsHovered(false)}
      onFocus={() => setHasInteracted(true)}
    >
      <a
        href={view.href}
        className="group block overflow-hidden rounded-xl border bg-card shadow-xs transition-colors hover:border-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <div className="flex items-center gap-3 border-b bg-muted px-3 py-2">
          <span aria-hidden="true" className="flex gap-1.5">
            <span className="size-2 rounded-full bg-border" />
            <span className="size-2 rounded-full bg-border" />
            <span className="size-2 rounded-full bg-border" />
          </span>
          <span className="min-w-0 flex-1 truncate rounded-md bg-background/80 px-2.5 py-1 font-mono text-xs text-muted-foreground">
            <span className="text-foreground">{view.host}</span>
            {view.path}
          </span>
        </div>
        <div
          key={view.id}
          lang={view.locale}
          dir={view.dir}
          style={view.fontFamily ? { fontFamily: view.fontFamily } : undefined}
          className="flex flex-col gap-4 p-5 motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in"
        >
          <p className="text-xl leading-tight font-extrabold tracking-[-0.03em] font-stretch-expanded">
            {view.name}
          </p>
          <ul className="grid grid-cols-2 gap-3">
            {view.products.map((product) => (
              <li
                key={product.id}
                className="flex min-h-24 flex-col justify-between gap-4 rounded-lg border bg-background p-3.5"
              >
                <span className="text-sm leading-snug font-bold font-stretch-semi-expanded">
                  {product.name}
                </span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {product.price}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </a>
      <RadioGroup
        aria-label="Demo store and language"
        value={view.id}
        onValueChange={(value) => {
          const nextIndex = views.findIndex((item) => item.id === value);
          if (nextIndex === -1) return;
          setHasInteracted(true);
          setIndex(nextIndex);
        }}
        className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2"
      >
        {[...groups.values()].map((group) => (
          <div key={group[0]?.slug} className="flex items-center gap-1">
            <span
              aria-hidden="true"
              className="me-1.5 font-mono text-xs text-muted-foreground"
            >
              {group[0]?.slug}
            </span>
            {group.map((item) => (
              <label
                key={item.id}
                className="relative inline-flex h-6 cursor-pointer items-center rounded-full px-2.5 text-xs leading-none font-medium text-muted-foreground transition-colors hover:text-foreground has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 has-[[data-checked]]:bg-foreground has-[[data-checked]]:text-background"
              >
                <RadioGroupItem
                  value={item.id}
                  className="absolute inset-0 aspect-auto size-auto border-0 opacity-0"
                />
                <span className="sr-only">{item.name}, </span>
                <span
                  lang={item.locale}
                  style={
                    item.fontFamily
                      ? { fontFamily: item.fontFamily }
                      : undefined
                  }
                >
                  {item.languageName}
                </span>
              </label>
            ))}
          </div>
        ))}
      </RadioGroup>
    </div>
  );
}
