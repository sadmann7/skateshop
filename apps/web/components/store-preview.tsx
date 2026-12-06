"use client";

import { cn } from "@skateshop/ui/lib/utils";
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
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const id = window.setInterval(
      () => setIndex((current) => (current + 1) % views.length),
      interval,
    );
    return () => window.clearInterval(id);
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
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
        {[...groups.values()].map((group) => (
          <div
            key={group[0]?.slug}
            role="group"
            aria-label={group[0]?.name}
            className="flex items-center gap-1"
          >
            <span className="me-1.5 font-mono text-xs text-muted-foreground">
              {group[0]?.slug}
            </span>
            {group.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={item.index === index}
                onClick={() => {
                  setHasInteracted(true);
                  setIndex(item.index);
                }}
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  item.index === index &&
                    "bg-foreground text-background hover:text-background",
                )}
              >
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
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
