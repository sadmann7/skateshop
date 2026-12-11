"use client";

import type * as React from "react";

import {
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import { cn } from "@skateshop/ui/lib/utils";
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  CheckIcon,
  ChevronDownIcon,
} from "lucide-react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { createContext, use, useState } from "react";
import { createPortal } from "react-dom";

interface BarSlots {
  preview: HTMLElement | null;
  actions: HTMLElement | null;
}

const BarSlotsContext = createContext<BarSlots>({
  preview: null,
  actions: null,
});

const sections = [
  { path: "", label: "Style" },
  { path: "/home", label: "Home page" },
  { path: "/navigation", label: "Navigation" },
  { path: "/pages", label: "Pages" },
  { path: "/blog", label: "Blog" },
  { path: "/cart", label: "Cart" },
];

interface EditorFrameProps {
  back: React.ReactNode;
  viewStore: React.ReactNode;
  children: React.ReactNode;
}

export function EditorFrame({ back, viewStore, children }: EditorFrameProps) {
  const [preview, setPreview] = useState<HTMLElement | null>(null);
  const [actions, setActions] = useState<HTMLElement | null>(null);

  return (
    <BarSlotsContext value={{ preview, actions }}>
      <header className="sticky top-0 z-30 flex min-h-14 flex-wrap items-center gap-x-2 gap-y-2 border-b border-border bg-card px-3 py-2.5 md:flex-nowrap md:py-0">
        <div className="flex min-w-0 items-center gap-1">
          {back}
          <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
          <SectionPicker />
        </div>
        <div
          ref={setPreview}
          className="hidden min-w-0 flex-1 items-center justify-center gap-2 empty:hidden lg:flex"
        />
        <div className="ms-auto flex items-center gap-2">
          {viewStore}
        </div>
        <div
          ref={setActions}
          className="flex min-w-0 basis-full items-center justify-end gap-2 empty:hidden md:basis-auto"
        />
      </header>
      {children}
    </BarSlotsContext>
  );
}

export function EditorBarPreview({ children }: { children: React.ReactNode }) {
  const { preview } = use(BarSlotsContext);
  return preview ? createPortal(children, preview) : null;
}

export function EditorBarActions({ children }: { children: React.ReactNode }) {
  const { actions } = use(BarSlotsContext);
  return actions ? createPortal(children, actions) : null;
}

export function BackLink({
  slug,
  storeName,
}: {
  slug: string;
  storeName: string;
}) {
  return (
    <Link
      href={`/dashboard/${slug}`}
      className="inline-flex h-8 min-w-0 items-center gap-1.5 rounded-md ps-1.5 pe-2 text-[13px]/5 font-medium text-foreground transition-colors hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <ArrowLeftIcon
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
      />
      <span className="sr-only">Back to </span>
      <span className="max-w-40 truncate max-sm:sr-only">{storeName}</span>
    </Link>
  );
}

export function ViewStoreLink({ storeUrl }: { storeUrl: string }) {
  return (
    <a
      href={storeUrl}
      target="_blank"
      rel="noreferrer"
      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-[13px]/5 text-soft-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      View store
      <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
    </a>
  );
}

function SectionPicker() {
  const { slug } = useParams<{ slug: string }>();
  const pathname = usePathname();
  const base = `/dashboard/${slug}/storefront`;
  const current =
    sections.find((section) =>
      section.path === ""
        ? pathname === base
        : pathname === `${base}${section.path}` ||
          pathname.startsWith(`${base}${section.path}/`),
    ) ?? sections[0]!;

  return (
    <Menu>
      <MenuTrigger
        aria-label={`Storefront section: ${current.label}`}
        className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2 text-[13px]/5 font-medium text-foreground transition-colors hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none data-open:bg-secondary"
      >
        {current.label}
        <ChevronDownIcon
          aria-hidden="true"
          className="size-3.5 text-muted-foreground"
        />
      </MenuTrigger>
      <MenuContent className="w-52 rounded-lg">
        {sections.map((section) => {
          const isCurrent = section === current;
          return (
            <MenuItem
              key={section.path}
              render={
                <Link
                  href={`${base}${section.path}`}
                  aria-current={isCurrent ? "page" : undefined}
                />
              }
              className={cn(
                "h-8 rounded-md text-[13px]",
                isCurrent && "font-medium",
              )}
            >
              <span className="flex-1">{section.label}</span>
              {isCurrent ? (
                <CheckIcon aria-hidden="true" className="size-4" />
              ) : null}
            </MenuItem>
          );
        })}
      </MenuContent>
    </Menu>
  );
}
