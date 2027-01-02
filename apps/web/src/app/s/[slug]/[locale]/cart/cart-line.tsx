"use client";

import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@skateshop/ui/components/number-input";
import { cn } from "@skateshop/ui/lib/utils";
import { ImageIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import * as React from "react";

import { VariantName } from "@/components/variant-name";

import { cartLayout } from "./cart-layout";

export interface CartViewLine {
  variantId: string;
  productName: string;
  variantName: string;
  href: string;
  image: { url: string; alt: string | null } | null;
  unitPrice: number;
  available: number;
  stockNote: string | null;
  limitNote: string;
  quantity: number;
}

type CartLineLabels = Record<
  "quantity" | "orderLimit" | "decrease" | "increase" | "remove",
  string
>;

interface CartLineProps {
  line: CartViewLine;
  isSheet: boolean;
  lineQuantityLimit: number;
  labels: CartLineLabels;
  price: (amount: number) => string;
  networkError?: string | null;
  onNavigate?: () => void;
  onQuantityChange: (quantity: number) => void;
}

export function CartLine({
  line,
  isSheet,
  lineQuantityLimit,
  labels,
  price,
  networkError,
  onNavigate,
  onQuantityChange,
}: CartLineProps) {
  const isLineOverStock = line.quantity > line.available;
  const lineNote = [
    line.stockNote,
    line.quantity >= lineQuantityLimit && line.available > lineQuantityLimit
      ? labels.orderLimit
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <li
      className={isSheet ? "flex items-start gap-3 py-4" : cartLayout.pageLine}
    >
      <Link
        href={line.href}
        onClick={onNavigate}
        tabIndex={-1}
        aria-hidden="true"
        className={
          isSheet
            ? "relative flex h-22 w-18 shrink-0 items-center justify-center overflow-hidden rounded-(--s-radius-button) bg-(--s-tile) shadow-(--s-tile-shadow-phone)"
            : cartLayout.pageThumb
        }
      >
        {line.image ? (
          <Image
            src={line.image.url}
            alt=""
            fill
            sizes="96px"
            className="object-cover"
          />
        ) : (
          <ImageIcon className="size-6 text-(--s-soft)/40" />
        )}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-(--s-tile-ring-overlay)"
        />
      </Link>

      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col gap-2.5",
            !isSheet && "lg:flex-row lg:items-start lg:gap-5",
          )}
        >
          <div
            className={cn(
              "flex min-w-0 flex-1 items-start justify-between gap-2",
              !isSheet && "lg:block",
            )}
          >
            <div
              className={cn(
                "flex min-w-0 flex-col gap-0.5",
                !isSheet && "lg:gap-1",
              )}
            >
              <Link
                href={line.href}
                onClick={onNavigate}
                className={cn(
                  "rounded-(--s-radius-badge) text-sm/5 font-medium text-(--s-foreground) hover:underline focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none",
                  !isSheet && "lg:text-base/6 lg:font-normal",
                )}
              >
                <bdi>{line.productName}</bdi>
              </Link>
              {isLineOverStock && line.stockNote ? (
                <>
                  <span
                    className={cn(
                      "text-[13px]/4.5 text-(--s-soft)",
                      !isSheet && "lg:text-sm/5",
                    )}
                  >
                    <VariantName name={line.variantName} />
                  </span>
                  <span
                    className={cn(
                      "text-[13px]/4.5 text-(--s-error)",
                      !isSheet && "lg:text-sm/5",
                    )}
                  >
                    {line.stockNote}
                  </span>
                </>
              ) : (
                <span
                  className={cn(
                    "text-[13px]/4.5 text-(--s-soft)",
                    !isSheet && "lg:text-sm/5",
                  )}
                >
                  <VariantName name={line.variantName} />
                  {lineNote ? ` · ${lineNote}` : null}
                </span>
              )}
            </div>

            <span
              className={cn(
                "shrink-0 text-sm/5 font-medium text-(--s-foreground) tabular-nums",
                !isSheet && "lg:hidden",
              )}
            >
              <bdi dir="ltr">{price(line.unitPrice * line.quantity)}</bdi>
            </span>
          </div>

          <div
            className={cn(
              "flex items-center justify-between gap-3",
              !isSheet && "lg:shrink-0 lg:items-center lg:gap-5",
            )}
          >
            <LineQuantity
              line={line}
              isOverStock={isLineOverStock || line.quantity > lineQuantityLimit}
              limit={lineQuantityLimit}
              labels={labels}
              isCompact={isSheet}
              onCommit={onQuantityChange}
            />
            <span
              className={cn(
                "hidden w-24 shrink-0 text-end text-base/9 text-(--s-foreground) tabular-nums rtl:w-27.5",
                !isSheet && "lg:inline-block",
              )}
            >
              <bdi dir="ltr">{price(line.unitPrice * line.quantity)}</bdi>
            </span>
            <button
              type="button"
              data-cart-line-remove=""
              onClick={() => onQuantityChange(0)}
              className={cn(
                "cursor-pointer rounded-(--s-radius-badge) text-[13px]/5 text-(--s-soft) underline underline-offset-4 transition-colors hover:text-(--s-foreground) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none",
                !isSheet && "lg:text-sm/9",
              )}
            >
              {labels.remove}
              <span className="sr-only">
                {" "}
                {line.productName}, {line.variantName}
              </span>
            </button>
          </div>
        </div>
        {networkError ? (
          <p
            role="alert"
            className={cn(
              "text-[13px]/4.5 text-(--s-error)",
              !isSheet && "lg:text-sm/5",
            )}
          >
            {networkError}
          </p>
        ) : null}
      </div>
    </li>
  );
}

interface LineQuantityProps {
  line: CartViewLine;
  isOverStock: boolean;
  limit: number;
  labels: CartLineLabels;
  isCompact: boolean;
  onCommit: (quantity: number) => void;
}

function LineQuantity({
  line,
  isOverStock,
  limit,
  labels,
  isCompact,
  onCommit,
}: LineQuantityProps) {
  const limitNoteId = React.useId();
  const [draft, setDraft] = React.useState<number | null>(null);
  const committedEventRef = React.useRef<Event | null>(null);

  return (
    <NumberInput
      value={draft ?? line.quantity}
      min={1}
      max={Math.max(Math.min(line.available, limit), 1)}
      onValueChange={(value, details) => {
        if (
          value !== null &&
          (details.reason === "increment-press" ||
            details.reason === "decrement-press") &&
          details.event?.type === "click"
        ) {
          // Controlled NumberInput skips onValueCommit on non-pointer step clicks.
          committedEventRef.current = details.event;
          setDraft(null);
          if (value !== line.quantity) onCommit(value);
          return;
        }
        setDraft(value);
      }}
      onValueCommit={(value, details) => {
        setDraft(null);
        if (details.event && details.event === committedEventRef.current) {
          committedEventRef.current = null;
          return;
        }
        if (value !== null && value !== line.quantity) onCommit(value);
      }}
    >
      <NumberInputGroup
        className={cn(
          "h-8 rounded-(--s-radius-button) border-0 bg-(--s-background) focus-within:ring-2 focus-within:ring-(--s-ring) dark:bg-(--s-background)",
          !isCompact && "lg:h-9",
          isOverStock
            ? "shadow-[inset_0_0_0_1px_var(--s-error)]"
            : cn(
                "shadow-[inset_0_0_0_1px_var(--s-control-line)]",
                !isCompact && "lg:shadow-[inset_0_0_0_1px_var(--s-line)]",
              ),
        )}
      >
        <NumberInputDecrement
          aria-label={labels.decrease}
          className={cn(
            "h-8 w-7.5 rounded-s-(--s-radius-button) text-(--s-body) hover:text-(--s-foreground) data-disabled:text-(--s-control-line) data-disabled:opacity-100 [&_svg]:size-3.5",
            !isCompact && "lg:size-9",
          )}
        />
        <NumberInputControl
          aria-label={`${labels.quantity}, ${line.productName} ${line.variantName}`}
          aria-describedby={limitNoteId}
          className={cn(
            "w-6 text-[13px] font-medium text-(--s-foreground)",
            !isCompact && "lg:w-7 lg:text-sm lg:font-normal",
          )}
        />
        <NumberInputIncrement
          aria-label={labels.increase}
          className={cn(
            "h-8 w-7.5 rounded-e-(--s-radius-button) text-(--s-body) hover:text-(--s-foreground) data-disabled:text-(--s-control-line) data-disabled:opacity-100 [&_svg]:size-3.5",
            !isCompact && "lg:size-9",
          )}
        />
      </NumberInputGroup>
      <span id={limitNoteId} hidden>
        {line.limitNote}
      </span>
    </NumberInput>
  );
}
