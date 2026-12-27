"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@skateshop/ui/components/dialog";
import { Skeleton } from "@skateshop/ui/components/skeleton";
import { cn } from "@skateshop/ui/lib/utils";
import { ImageIcon, XIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import * as React from "react";

import { useCartCount } from "@/components/cart-provider";

import {
  BuyForm,
  buyFormLayout,
  type BuyFormProps,
} from "./[product]/buy-form";
import {
  ProductPriceDisplay,
  ProductSelectionProvider,
} from "./[product]/product-selection";
import { cardActionClassName, CardActionIcon } from "./card-action";

export interface QuickViewData {
  href: string;
  buyForm: BuyFormProps;
}

type QuickViewState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; data: QuickViewData; loadedAt: number };

const freshForMs = 30_000;

interface QuickViewProps {
  dataUrl: string;
  productName: string;
  productLanguage: { lang?: string; dir?: string };
  image: { url: string } | null;
  labels: Record<"trigger" | "close" | "details" | "error" | "retry", string>;
}

export function QuickView({
  dataUrl,
  productName,
  productLanguage,
  image,
  labels,
}: QuickViewProps) {
  const [open, setOpen] = React.useState(false);
  const [state, setState] = React.useState<QuickViewState>({
    status: "idle",
  });
  const isLoading = React.useRef(false);
  const content = React.useRef<HTMLDivElement>(null);
  const { hasSheet, opensSheetOnAdd } = useCartCount();

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) load();
  }

  function onAdded() {
    if (hasSheet && opensSheetOnAdd) setOpen(false);
  }

  function onRetry() {
    content.current?.focus();
    load();
  }

  function load() {
    if (isLoading.current) return;
    if (
      state.status === "ready" &&
      (open || Date.now() - state.loadedAt < freshForMs)
    ) {
      return;
    }
    isLoading.current = true;
    if (state.status !== "ready") setState({ status: "loading" });
    fetch(dataUrl, { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error(`Quick view ${response.status}`);
        return response.json() as Promise<QuickViewData>;
      })
      .then((data) => setState({ status: "ready", data, loadedAt: Date.now() }))
      .catch((error: unknown) => {
        console.error(error);
        setState((current) =>
          current.status === "ready" ? current : { status: "error" },
        );
      })
      .finally(() => {
        isLoading.current = false;
      });
  }

  return (
    <Dialog presentation="auto" open={open} onOpenChange={onOpenChange}>
      <DialogTrigger
        onPointerEnter={load}
        onFocus={load}
        className={cardActionClassName}
      >
        <CardActionIcon status="idle" />
        <span className="sr-only">
          {labels.trigger} {productName}
        </span>
      </DialogTrigger>
      <DialogBackdrop className="bg-black/30 dark:bg-black/60" />
      <DialogContent
        ref={content}
        aria-busy={state.status === "loading" || undefined}
        className={cn(
          "s-ui flex flex-col overflow-y-auto bg-(--s-background) text-(--s-foreground)",
          "data-[presentation=sheet]:max-h-[85dvh] data-[presentation=sheet]:w-full data-[presentation=sheet]:rounded-t-(--s-radius-tile) data-[presentation=sheet]:pb-[env(safe-area-inset-bottom)]",
          "data-[presentation=dialog]:fixed data-[presentation=dialog]:inset-s-1/2 data-[presentation=dialog]:top-1/2 data-[presentation=dialog]:max-h-[calc(100dvh-2rem)] data-[presentation=dialog]:w-[calc(100%-2rem)] data-[presentation=dialog]:max-w-3xl data-[presentation=dialog]:-translate-y-1/2 data-[presentation=dialog]:rounded-(--s-radius-tile) data-[presentation=dialog]:shadow-(--s-tile-shadow-hover) data-[presentation=dialog]:transition-[opacity,scale] data-[presentation=dialog]:duration-150 data-[presentation=dialog]:data-ending-style:scale-98 data-[presentation=dialog]:data-ending-style:opacity-0 data-[presentation=dialog]:data-starting-style:scale-98 data-[presentation=dialog]:data-starting-style:opacity-0 motion-reduce:transition-none data-[presentation=dialog]:ltr:-translate-x-1/2 data-[presentation=dialog]:rtl:translate-x-1/2",
        )}
      >
        <div className="grid gap-4 p-4 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-6 md:p-6">
          <div className="relative hidden aspect-4/5 items-center justify-center overflow-hidden rounded-(--s-radius-tile) bg-(--s-tile) md:flex">
            {image ? (
              <Image
                src={image.url}
                alt=""
                fill
                sizes="320px"
                className="object-cover"
              />
            ) : (
              <ImageIcon
                aria-hidden="true"
                className="size-8 text-(--s-soft)/35"
              />
            )}
          </div>

          <ProductSelectionProvider>
            <div className="flex min-w-0 flex-col gap-4 md:pt-1">
              <div className="flex items-start gap-3">
                {image ? (
                  <div className="relative size-16 shrink-0 overflow-hidden rounded-(--s-radius-badge) bg-(--s-tile) md:hidden">
                    <Image
                      src={image.url}
                      alt=""
                      fill
                      sizes="64px"
                      className="object-cover"
                    />
                  </div>
                ) : null}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <DialogTitle
                    {...productLanguage}
                    className="s-heading text-xl/7 text-balance wrap-anywhere text-(--s-foreground) md:text-2xl/8"
                  >
                    {productName}
                  </DialogTitle>
                  {state.status === "ready" ? (
                    <ProductPriceDisplay
                      variants={state.data.buyForm.variants}
                      defaultVariantId={
                        state.data.buyForm.variants.find(
                          (variant) => !variant.isSoldOut,
                        )?.id ?? null
                      }
                    />
                  ) : state.status === "error" ? null : (
                    <Skeleton
                      aria-hidden="true"
                      className="h-8 w-24 rounded-(--s-radius-badge)"
                    />
                  )}
                </div>
                <DialogClose
                  aria-label={labels.close}
                  className="-me-2 -mt-1 inline-flex size-10 shrink-0 items-center justify-center rounded-(--s-radius-button) text-(--s-soft) transition-colors hover:text-(--s-foreground) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
                >
                  <XIcon aria-hidden="true" className="size-5" />
                </DialogClose>
              </div>

              {state.status === "ready" ? (
                <>
                  <BuyForm
                    {...state.data.buyForm}
                    hasStickyBar={false}
                    onAdded={onAdded}
                  />
                  <Link
                    href={state.data.href}
                    className="self-start rounded-(--s-radius-badge) text-sm/5 text-(--s-body) underline underline-offset-4 transition-colors hover:text-(--s-foreground) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
                  >
                    {labels.details}
                  </Link>
                </>
              ) : state.status === "error" ? (
                <div className="flex flex-col items-start gap-3">
                  <p role="alert" className="text-sm/5 text-(--s-error)">
                    {labels.error}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onRetry}
                    className="h-10 rounded-(--s-radius-button) border-0 bg-transparent px-4 text-sm/5 font-medium text-(--s-foreground) shadow-[inset_0_0_0_1px_var(--s-control-line)] transition-shadow hover:shadow-[inset_0_0_0_1px_var(--s-foreground)] focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
                  >
                    {labels.retry}
                  </Button>
                </div>
              ) : (
                <>
                  <div aria-hidden="true" className={buyFormLayout.form}>
                    <div className={buyFormLayout.optionsSection}>
                      <div className={buyFormLayout.optionsHeader}>
                        <Skeleton className="h-5 w-16 rounded-(--s-radius-badge)" />
                        <Skeleton className="h-5 w-18 rounded-(--s-radius-badge)" />
                      </div>
                      <div className={buyFormLayout.optionsGroup}>
                        <Skeleton className={buyFormLayout.optionChip} />
                        <Skeleton className={buyFormLayout.optionChip} />
                      </div>
                      <Skeleton className="h-4 w-28 rounded-(--s-radius-badge)" />
                    </div>
                    <Skeleton
                      className={cn(
                        buyFormLayout.ctaHeight,
                        "rounded-(--s-radius-button)",
                      )}
                    />
                  </div>
                  <Skeleton
                    aria-hidden="true"
                    className="h-5 w-28 self-start rounded-(--s-radius-badge)"
                  />
                </>
              )}
            </div>
          </ProductSelectionProvider>
        </div>
      </DialogContent>
    </Dialog>
  );
}
