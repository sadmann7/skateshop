"use client";

import {
  RadioGroup,
  RadioGroupItem,
} from "@skateshop/ui/components/radio-group";
import { cn } from "@skateshop/ui/lib/utils";
import * as React from "react";

import { buyVariant } from "./actions";

interface BuyFormVariant {
  id: string;
  name: string;
  price: string;
  stock: number;
  isSoldOut: boolean;
}

interface BuyFormProps {
  slug: string;
  locale: string;
  product: string;
  variants: BuyFormVariant[];
  canAcceptPayments: boolean;
  labels: {
    options: string;
    buy: string;
    soldOut: string;
    inStock: string;
    stripeNote: string;
  };
  errors: Record<"soldOut" | "unavailable" | "failed", string>;
}

export function BuyForm({
  slug,
  locale,
  product,
  variants,
  canAcceptPayments,
  labels,
  errors,
}: BuyFormProps) {
  const [state, formAction, isPending] = React.useActionState(buyVariant, null);
  const labelId = React.useId();
  const firstAvailable = variants.find((variant) => !variant.isSoldOut);
  const [variantId, setVariantId] = React.useState(
    firstAvailable?.id ?? variants[0]?.id ?? null,
  );

  const selected =
    variants.find((variant) => variant.id === variantId) ??
    firstAvailable ??
    variants[0];
  const stockLabel =
    selected && !selected.isSoldOut
      ? labels.inStock.replace("{count}", String(selected.stock))
      : null;

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="product" value={product} />

      {selected ? (
        <p className="text-xl sm:text-[22px]">
          <bdi dir="ltr" className="font-mono font-medium tabular-nums">
            {selected.price}
          </bdi>
        </p>
      ) : null}

      <div className="flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between gap-3">
          <span id={labelId} className="text-sm font-medium">
            {labels.options}
          </span>
          {stockLabel ? (
            <span className="text-[13px] text-muted-foreground tabular-nums">
              {stockLabel}
            </span>
          ) : null}
        </div>
        <RadioGroup
          name="variantId"
          aria-labelledby={labelId}
          value={variantId}
          onValueChange={setVariantId}
          required
          className="flex w-auto flex-wrap gap-2"
        >
          {variants.map((variant) => (
            <label
              key={variant.id}
              className={cn(
                "relative inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border px-4 text-sm transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                variant.isSoldOut
                  ? "cursor-not-allowed border-dashed text-muted-foreground"
                  : "bg-card hover:border-foreground/40 has-[[data-checked]]:border-2 has-[[data-checked]]:border-foreground",
              )}
            >
              <RadioGroupItem
                value={variant.id}
                disabled={variant.isSoldOut}
                className="absolute inset-0 aspect-auto size-auto border-0 opacity-0 after:hidden"
              />
              <bdi
                dir="ltr"
                className={cn(
                  "font-mono font-medium",
                  variant.isSoldOut && "line-through",
                )}
              >
                {variant.name}
              </bdi>
              {variant.isSoldOut ? (
                <span className="text-xs text-muted-foreground">
                  {labels.soldOut}
                </span>
              ) : null}
            </label>
          ))}
        </RadioGroup>
      </div>

      {!firstAvailable ? (
        <p className="text-sm text-muted-foreground">{labels.soldOut}</p>
      ) : canAcceptPayments ? (
        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="submit"
            disabled={isPending || !selected || selected.isSoldOut}
            style={{
              backgroundColor: "var(--store-accent)",
              color: "var(--store-accent-foreground)",
            }}
            className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-[10px] px-5 text-[15px] font-semibold transition-opacity hover:opacity-90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 sm:h-12"
          >
            <span>{labels.buy}</span>
            {selected ? (
              <>
                <span aria-hidden="true">·</span>
                <bdi dir="ltr" className="font-mono tabular-nums">
                  {selected.price}
                </bdi>
              </>
            ) : null}
          </button>
          <p className="text-center text-xs text-muted-foreground sm:text-[13px]">
            {labels.stripeNote}
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{errors.unavailable}</p>
      )}
      {state ? (
        <p role="alert" className="text-sm text-destructive">
          {errors[state.error]}
        </p>
      ) : null}
    </form>
  );
}
