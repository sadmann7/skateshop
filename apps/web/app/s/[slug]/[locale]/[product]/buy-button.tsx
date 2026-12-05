"use client";

import { Button } from "@skateshop/ui/components/button";
import * as React from "react";

import { buyVariant } from "./actions";

export function BuyButton({
  slug,
  locale,
  product,
  variantId,
  label,
  errors,
}: {
  slug: string;
  locale: string;
  product: string;
  variantId: string;
  label: string;
  errors: Record<"soldOut" | "unavailable" | "failed", string>;
}) {
  const [state, formAction, isPending] = React.useActionState(buyVariant, null);

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="product" value={product} />
      <input type="hidden" name="variantId" value={variantId} />
      <Button type="submit" size="sm" disabled={isPending}>
        {label}
      </Button>
      {state ? (
        <p role="alert" className="text-xs text-destructive">
          {errors[state.error]}
        </p>
      ) : null}
    </form>
  );
}
