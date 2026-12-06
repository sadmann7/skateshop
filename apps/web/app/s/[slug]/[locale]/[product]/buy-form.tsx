"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  RadioGroup,
  RadioGroupItem,
} from "@skateshop/ui/components/radio-group";
import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";
import * as React from "react";

import { useCartCount } from "@/components/cart-provider";

import { addToCart, type AddToCartState } from "../cart/actions";

interface BuyFormVariant {
  id: string;
  name: string;
  price: string;
  stock: number;
  isSoldOut: boolean;
}

export interface BuyFormProps {
  slug: string;
  locale: string;
  cartHref: string;
  variants: BuyFormVariant[];
  canAcceptPayments: boolean;
  labels: Record<
    "options" | "addToCart" | "soldOut" | "added" | "viewCart" | "inStock",
    string
  >;
  errors: Record<Extract<AddToCartState, { error: unknown }>["error"], string>;
  isLoading?: boolean;
}

export function BuyForm({
  slug,
  locale,
  cartHref,
  variants,
  canAcceptPayments,
  labels,
  errors,
  isLoading = false,
}: BuyFormProps) {
  const { addPendingCount } = useCartCount();
  const [state, formAction, isPending] = React.useActionState(
    (previous: AddToCartState | null, formData: FormData) => {
      addPendingCount(1);
      return addToCart(previous, formData);
    },
    null,
  );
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
    selected && !selected.isSoldOut && !isLoading
      ? labels.inStock.replace("{count}", String(selected.stock))
      : null;

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="locale" value={locale} />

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
          disabled={isLoading}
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
          <Button
            type="submit"
            size="lg"
            disabled={isLoading || isPending || !selected || selected.isSoldOut}
            style={{
              backgroundColor: "var(--store-accent)",
              color: "var(--store-accent-foreground)",
            }}
            className="h-11 w-full gap-1.5 rounded-[10px] px-5 text-[15px] font-semibold hover:opacity-90 sm:h-12"
          >
            <span>{labels.addToCart}</span>
            {selected ? (
              <>
                <span aria-hidden="true">·</span>
                <bdi dir="ltr" className="font-mono tabular-nums">
                  {selected.price}
                </bdi>
              </>
            ) : null}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{errors.unavailable}</p>
      )}
      <p role="status" className="text-sm empty:-mt-4">
        {state && "status" in state ? (
          <>
            {labels.added}{" "}
            <Link
              href={cartHref}
              className="font-medium underline underline-offset-4"
            >
              {labels.viewCart}
            </Link>
          </>
        ) : null}
      </p>
      {state && "error" in state ? (
        <p role="alert" className="text-sm text-destructive">
          {errors[state.error]}
        </p>
      ) : null}
    </form>
  );
}
