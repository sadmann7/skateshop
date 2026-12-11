"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@skateshop/ui/components/popover";
import { cn } from "@skateshop/ui/lib/utils";
import { LoaderCircleIcon } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import type { BuyFormProps } from "./[product]/buy-form";

import {
  cardActionClassName,
  CardActionError,
  CardActionIcon,
  useAddedStatus,
} from "./quick-add-button";
import { useAddToCart } from "./use-add-to-cart";

export interface QuickAddData {
  href: string;
  buyForm: BuyFormProps;
}

type QuickAddDataState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; data: QuickAddData; loadedAt: number };

const freshForMs = 30_000;

interface QuickAddOptionsProps {
  dataUrl: string;
  productName: string;
  productLanguage: { lang?: string; dir?: string };
  labels: Record<
    | "trigger"
    | "adding"
    | "added"
    | "addedStatus"
    | "soldOut"
    | "details"
    | "error"
    | "retry",
    string
  >;
}

export function QuickAddOptions({
  dataUrl,
  productName,
  productLanguage,
  labels,
}: QuickAddOptionsProps) {
  const [open, setOpen] = React.useState(false);
  const [data, setData] = React.useState<QuickAddDataState>({
    status: "idle",
  });
  const request = React.useRef<AbortController | null>(null);
  const content = React.useRef<HTMLDivElement>(null);
  const [state, formAction, isPending, opensSheet] = useAddToCart();
  const [submittedId, setSubmittedId] = React.useState<string | null>(null);
  const status = useAddedStatus(state, isPending);
  const [seenState, setSeenState] = React.useState<typeof state>(null);
  const error =
    !isPending && state !== seenState && state && "error" in state
      ? state.error
      : null;
  const addedAt = state && "status" in state ? state.at : null;
  const [closedAt, setClosedAt] = React.useState<number | null>(null);
  const labelId = React.useId();

  if (addedAt !== null && addedAt !== closedAt) {
    setClosedAt(addedAt);
    setOpen(false);
  }

  function load() {
    if (data.status === "loading") return;
    if (
      data.status === "ready" &&
      (open || Date.now() - data.loadedAt < freshForMs)
    ) {
      return;
    }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    if (data.status !== "ready") setData({ status: "loading" });
    fetch(dataUrl, { cache: "no-store", signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`Quick add ${response.status}`);
        return response.json() as Promise<QuickAddData>;
      })
      .then((next) =>
        setData({ status: "ready", data: next, loadedAt: Date.now() }),
      )
      .catch((error_: unknown) => {
        if (controller.signal.aborted) return;
        console.error(error_);
        setData((current) =>
          current.status === "ready" ? current : { status: "error" },
        );
      });
  }

  function onRetry() {
    content.current?.focus();
    load();
  }

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) return;
    setSeenState(state);
    load();
  }

  const buyForm = data.status === "ready" ? data.data.buyForm : null;
  const prices = new Set(buyForm?.variants.map((variant) => variant.price));
  const showsPrices = prices.size > 1;
  const triggerLabel =
    status === "pending"
      ? labels.adding
      : status === "added"
        ? labels.added
        : labels.trigger;

  return (
    <div className="flex flex-col items-end gap-1.5">
      {error && !open && buyForm ? (
        <CardActionError>{buyForm.errors[error]}</CardActionError>
      ) : null}
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger
          data-status={status}
          onPointerEnter={load}
          onFocus={load}
          className={cardActionClassName}
        >
          <CardActionIcon status={status} />
          <span className="sr-only">
            {triggerLabel} {productName}
          </span>
        </PopoverTrigger>
        <PopoverContent
          ref={content}
          side="top"
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="s-ui w-64 max-w-[calc(100vw-1.5rem)] gap-3 rounded-(--s-radius-menu) bg-(--s-background) p-3 text-(--s-foreground) shadow-(--s-tile-shadow-hover) ring-0"
        >
          <div className="flex items-baseline justify-between gap-3">
            <PopoverTitle
              {...productLanguage}
              className="min-w-0 truncate text-sm/5 font-medium text-(--s-foreground)"
            >
              {productName}
            </PopoverTitle>
            {buyForm && !showsPrices && buyForm.variants[0] ? (
              <span className="shrink-0 text-sm/5 text-(--s-soft) tabular-nums">
                <bdi dir="ltr">{buyForm.variants[0].price}</bdi>
              </span>
            ) : null}
          </div>

          {buyForm ? (
            <form action={formAction} className="flex flex-col gap-2">
              <input type="hidden" name="slug" value={buyForm.slug} />
              <input type="hidden" name="locale" value={buyForm.locale} />
              <span id={labelId} className="text-xs/4 text-(--s-soft)">
                {buyForm.labels.options}
              </span>
              <div
                role="group"
                aria-labelledby={labelId}
                className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-1.5"
              >
                {buyForm.variants.map((variant) => (
                  <Button
                    key={variant.id}
                    type="submit"
                    name="variantId"
                    value={variant.id}
                    onClick={() => setSubmittedId(variant.id)}
                    disabled={
                      isPending ||
                      variant.isSoldOut ||
                      !buyForm.canAcceptPayments
                    }
                    focusableWhenDisabled={!variant.isSoldOut}
                    className={cn(
                      "relative flex h-auto min-h-10 flex-col gap-0 rounded-(--s-radius-button) border-0 px-2 py-1.5 text-sm/5 font-normal whitespace-normal transition-[box-shadow,background-color] duration-150 focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--s-ring) focus-visible:outline-solid disabled:opacity-100 md:min-h-9",
                      variant.isSoldOut
                        ? "bg-transparent text-(--s-disabled-foreground) shadow-[inset_0_0_0_1px_var(--s-line)]"
                        : "bg-(--s-background) text-(--s-foreground) shadow-[inset_0_0_0_1px_var(--s-control-line)] hover:bg-(--s-subtle) hover:shadow-[inset_0_0_0_1px_var(--s-foreground)]",
                    )}
                  >
                    {isPending && submittedId === variant.id ? (
                      <>
                        <LoaderCircleIcon
                          aria-hidden="true"
                          className="size-4 motion-safe:animate-spin"
                        />
                        <span className="sr-only">
                          {labels.adding} {variant.name}
                        </span>
                      </>
                    ) : (
                      <bdi
                        dir="ltr"
                        className={cn(
                          "wrap-anywhere",
                          variant.isSoldOut && "line-through",
                        )}
                      >
                        {variant.name}
                      </bdi>
                    )}
                    {showsPrices &&
                    !(isPending && submittedId === variant.id) ? (
                      <bdi
                        dir="ltr"
                        className="text-xs/4 text-(--s-soft) tabular-nums"
                      >
                        {variant.price}
                      </bdi>
                    ) : null}
                    {variant.isSoldOut ? (
                      <span className="sr-only">, {labels.soldOut}</span>
                    ) : null}
                  </Button>
                ))}
              </div>
              {!buyForm.canAcceptPayments ? (
                <p className="text-xs/4 text-(--s-soft)">
                  {buyForm.errors.unavailable}
                </p>
              ) : null}
              {error ? (
                <p role="alert" className="text-xs/4 text-(--s-error)">
                  {buyForm.errors[error]}
                </p>
              ) : null}
            </form>
          ) : data.status === "error" ? (
            <div className="flex flex-col items-start gap-2">
              <p role="alert" className="text-xs/4 text-(--s-error)">
                {labels.error}
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={onRetry}
                className="h-9 rounded-(--s-radius-button) border-0 bg-transparent px-3 text-sm/5 font-medium text-(--s-foreground) shadow-[inset_0_0_0_1px_var(--s-control-line)] hover:bg-(--s-subtle) focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--s-ring) focus-visible:outline-solid"
              >
                {labels.retry}
              </Button>
            </div>
          ) : (
            <div aria-hidden="true" className="flex flex-col gap-2">
              <div className="h-4 w-12 rounded-(--s-radius-badge) bg-(--s-tile) motion-safe:animate-pulse" />
              <div className="grid grid-cols-3 gap-1.5">
                <div className="h-10 rounded-(--s-radius-button) bg-(--s-tile) motion-safe:animate-pulse md:h-9" />
                <div className="h-10 rounded-(--s-radius-button) bg-(--s-tile) motion-safe:animate-pulse md:h-9" />
                <div className="h-10 rounded-(--s-radius-button) bg-(--s-tile) motion-safe:animate-pulse md:h-9" />
              </div>
            </div>
          )}

          {data.status === "ready" ? (
            <Link
              href={data.data.href}
              className="self-start text-xs/4 text-(--s-body) underline underline-offset-4 transition-colors hover:text-(--s-foreground)"
            >
              {labels.details}
            </Link>
          ) : null}
        </PopoverContent>
      </Popover>
      <span role="status" className="sr-only">
        {status === "added" && !opensSheet ? labels.addedStatus : null}
      </span>
    </div>
  );
}
