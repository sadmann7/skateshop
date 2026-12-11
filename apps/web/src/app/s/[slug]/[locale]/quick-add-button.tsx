"use client";

import { Button } from "@skateshop/ui/components/button";
import { CheckIcon, LoaderCircleIcon, PlusIcon } from "lucide-react";
import * as React from "react";

import type { AddToCartState } from "./cart/actions";

import { useAddToCart } from "./use-add-to-cart";

const addedDisplayMs = 2000;

export const cardActionClassName =
  "s-ui relative inline-flex size-10 shrink-0 items-center justify-center rounded-(--s-radius-button) border-0 bg-(--s-background) p-0 text-(--s-foreground) shadow-(--s-badge-shadow) transition-[background-color,scale] duration-150 ease-out outline-none before:absolute before:-inset-1 hover:bg-(--s-subtle) focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-(--s-ring) active:scale-95 disabled:opacity-100 aria-expanded:bg-(--s-subtle) motion-reduce:transition-none dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/36%)] md:size-9 md:before:-inset-1.5 [&_svg]:size-4.5";

export type CardActionStatus = "idle" | "pending" | "added";

export function CardActionIcon({ status }: { status: CardActionStatus }) {
  return (
    <span
      aria-hidden="true"
      className="relative grid size-4.5 *:col-start-1 *:row-start-1 *:transition-[opacity,scale] *:duration-150 *:ease-out motion-reduce:*:transition-none"
    >
      <PlusIcon
        data-hidden={status === "idle" ? undefined : ""}
        className="data-hidden:scale-50 data-hidden:opacity-0"
      />
      <LoaderCircleIcon
        data-hidden={status === "pending" ? undefined : ""}
        className="data-hidden:scale-50 data-hidden:opacity-0 motion-safe:animate-spin"
      />
      <CheckIcon
        data-hidden={status === "added" ? undefined : ""}
        className="data-hidden:scale-50 data-hidden:opacity-0"
      />
    </span>
  );
}

export function CardActionError({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className="s-ui max-w-full rounded-(--s-radius-button) bg-(--s-background) px-2.5 py-1.5 text-xs/4 text-(--s-error) shadow-(--s-badge-shadow)"
    >
      {children}
    </p>
  );
}

export function useAddedStatus(
  state: AddToCartState | null,
  isPending: boolean,
) {
  const addedAt = state && "status" in state ? state.at : null;
  const [settledAt, setSettledAt] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (addedAt === null) return;
    const timeout = setTimeout(() => setSettledAt(addedAt), addedDisplayMs);
    return () => clearTimeout(timeout);
  }, [addedAt]);

  const isAdded = !isPending && addedAt !== null && settledAt !== addedAt;
  const status: CardActionStatus = isPending
    ? "pending"
    : isAdded
      ? "added"
      : "idle";
  return status;
}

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
  const status = useAddedStatus(state, isPending);
  const error = !isPending && state && "error" in state ? state.error : null;

  return (
    <form action={formAction} className="flex flex-col items-end gap-1.5">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="variantId" value={variantId} />
      {error ? <CardActionError>{errors[error]}</CardActionError> : null}
      <Button
        type="submit"
        disabled={isPending}
        focusableWhenDisabled
        data-status={status}
        className={cardActionClassName}
      >
        <CardActionIcon status={status} />
        <span className="sr-only">
          {status === "pending"
            ? labels.adding
            : status === "added"
              ? labels.added
              : labels.add}{" "}
          {productName}
        </span>
      </Button>
      <span role="status" className="sr-only">
        {status === "added" && !opensSheet ? labels.addedStatus : null}
      </span>
    </form>
  );
}
