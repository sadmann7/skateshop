"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  RadioGroup,
  RadioGroupItem,
} from "@skateshop/ui/components/radio-group";
import { LockIcon, ShoppingBagIcon } from "lucide-react";
import * as React from "react";

import { buyVariant } from "./actions";

interface BuyFormVariant {
  id: string;
  name: string;
  price: string;
  isSoldOut: boolean;
}

interface BuyFormProps {
  slug: string;
  locale: string;
  product: string;
  variants: BuyFormVariant[];
  canAcceptPayments: boolean;
  labels: Record<
    "options" | "buy" | "soldOut" | "secureCheckout" | "guestCheckout",
    string
  >;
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
  const [variantId, setVariantId] = React.useState(firstAvailable?.id ?? null);
  const selected =
    variants.find((variant) => variant.id === variantId) ?? variants[0];
  const hasOneVariant = variants.length === 1;

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="product" value={product} />
      {selected ? (
        <p className="text-2xl font-semibold tabular-nums">
          {selected.isSoldOut ? labels.soldOut : selected.price}
        </p>
      ) : null}
      <div className={hasOneVariant ? "sr-only" : "flex flex-col gap-3"}>
        <span id={labelId} className="text-sm font-medium">
          {labels.options}
        </span>
        <RadioGroup
          name="variantId"
          aria-labelledby={labelId}
          value={variantId}
          onValueChange={setVariantId}
          required
          className="grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2"
        >
          {variants.map((variant) => (
            <label
              key={variant.id}
              className="relative flex h-11 cursor-pointer items-center justify-center rounded-lg border bg-card px-3 text-sm font-medium transition-colors hover:border-foreground/40 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-[[data-checked]]:border-foreground has-[[data-checked]]:bg-foreground has-[[data-checked]]:text-background has-[[data-disabled]]:cursor-not-allowed has-[[data-disabled]]:bg-transparent has-[[data-disabled]]:text-muted-foreground has-[[data-disabled]]:line-through has-[[data-disabled]]:hover:border-border"
            >
              <RadioGroupItem
                value={variant.id}
                disabled={variant.isSoldOut}
                className="sr-only"
              />
              <bdi>{variant.name}</bdi>
              {variant.isSoldOut ? (
                <span className="sr-only">, {labels.soldOut}</span>
              ) : null}
            </label>
          ))}
        </RadioGroup>
      </div>
      {!firstAvailable ? null : canAcceptPayments ? (
        <Button type="submit" size="lg" disabled={isPending} className="h-12">
          {labels.buy}
        </Button>
      ) : (
        <p className="rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">
          {errors.unavailable}
        </p>
      )}
      {state ? (
        <p role="alert" className="text-sm text-destructive">
          {errors[state.error]}
        </p>
      ) : null}
      <ul className="flex flex-col gap-2 border-t pt-6 text-sm text-muted-foreground">
        <li className="flex items-center gap-2.5">
          <LockIcon aria-hidden="true" className="size-4 shrink-0" />
          {labels.secureCheckout}
        </li>
        <li className="flex items-center gap-2.5">
          <ShoppingBagIcon aria-hidden="true" className="size-4 shrink-0" />
          {labels.guestCheckout}
        </li>
      </ul>
    </form>
  );
}
