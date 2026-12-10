"use client";

import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import * as React from "react";

import type { AddToCartState } from "./cart/actions";

import { useAddToCart } from "./use-add-to-cart";

const addedDisplayMs = 2000;

export const cardActionClassName =
  "s-ui inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-(--s-radius-button) bg-(--s-background) px-3 text-[13px]/5 font-medium text-(--s-foreground) shadow-(--s-badge-shadow) transition-[opacity,background-color] duration-150 hover:bg-(--s-subtle) focus-visible:opacity-100 focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-(--s-ring) disabled:opacity-100 data-open:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100 md:h-10 md:text-sm/5 [&_svg]:size-4";

interface QuickAddButtonProps {
  slug: string;
  locale: string;
  variantId: string;
  productName: string;
  labels: Record<"add" | "adding" | "added" | "addedStatus", string>;
  errors: Record<Extract<AddToCartState, { error: unknown }>["error"], string>;
}

export function QuickAddButton({
  slug,
  locale,
  variantId,
  productName,
  labels,
  errors,
}: QuickAddButtonProps) {
  const [state, formAction, isPending, opensSheet] = useAddToCart();
  const addedAt = state && "status" in state ? state.at : null;
  const [settledAt, setSettledAt] = React.useState<number | null>(null);
  const isAdded = !isPending && addedAt !== null && settledAt !== addedAt;
  const error = !isPending && state && "error" in state ? state.error : null;

  React.useEffect(() => {
    if (addedAt === null) return;
    const timeout = setTimeout(() => setSettledAt(addedAt), addedDisplayMs);
    return () => clearTimeout(timeout);
  }, [addedAt]);

  return (
    <form action={formAction} className="flex flex-col gap-1.5">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="variantId" value={variantId} />
      {error ? (
        <p
          role="alert"
          className="rounded-(--s-radius-button) bg-(--s-background) px-2.5 py-1.5 text-xs/4 text-(--s-error) shadow-(--s-badge-shadow)"
        >
          {errors[error]}
        </p>
      ) : null}
      <Button
        type="submit"
        disabled={isPending}
        focusableWhenDisabled
        data-active={isPending || isAdded || error ? "" : undefined}
        className={cn(cardActionClassName, "border-0 data-active:opacity-100")}
      >
        {isAdded ? <CheckIcon aria-hidden="true" /> : null}
        {isPending ? labels.adding : isAdded ? labels.added : labels.add}
        <span className="sr-only"> {productName}</span>
      </Button>
      <span role="status" className="sr-only">
        {isAdded && !opensSheet ? labels.addedStatus : null}
      </span>
    </form>
  );
}
