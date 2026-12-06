"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  RadioGroup,
  RadioGroupItem,
} from "@skateshop/ui/components/radio-group";
import Link from "next/link";
import * as React from "react";

import { useCartCount } from "@/components/cart-provider";

import { addToCart, type AddToCartState } from "../cart/actions";

interface BuyFormVariant {
  id: string;
  name: string;
  price: string;
  isSoldOut: boolean;
}

export interface BuyFormProps {
  slug: string;
  locale: string;
  cartHref: string;
  variants: BuyFormVariant[];
  canAcceptPayments: boolean;
  labels: Record<
    "options" | "addToCart" | "soldOut" | "added" | "viewCart",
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
  const [variantId, setVariantId] = React.useState(firstAvailable?.id ?? null);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="locale" value={locale} />
      <span id={labelId} className="text-sm font-medium">
        {labels.options}
      </span>
      <RadioGroup
        name="variantId"
        aria-labelledby={labelId}
        value={variantId}
        onValueChange={setVariantId}
        required
        disabled={isLoading}
        className="gap-2"
      >
        {variants.map((variant) => (
          <label
            key={variant.id}
            className="flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 transition-colors hover:border-foreground/30 has-[[data-checked]]:border-foreground has-[[data-disabled]]:cursor-not-allowed has-[[data-disabled]]:text-muted-foreground has-[[data-disabled]]:hover:border-border"
          >
            <RadioGroupItem value={variant.id} disabled={variant.isSoldOut} />
            <bdi className="flex-1 font-medium">{variant.name}</bdi>
            <span className="text-sm text-muted-foreground tabular-nums">
              {variant.isSoldOut ? labels.soldOut : variant.price}
            </span>
          </label>
        ))}
      </RadioGroup>
      {isLoading && canAcceptPayments ? (
        <Button type="submit" size="lg" disabled className="mt-2">
          {labels.addToCart}
        </Button>
      ) : !firstAvailable ? null : canAcceptPayments ? (
        <Button type="submit" size="lg" disabled={isPending} className="mt-2">
          {labels.addToCart}
        </Button>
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
