"use client";

import { cn } from "@skateshop/ui/lib/utils";
import * as React from "react";

import {
  buyAgain,
  type BuyAgainState,
} from "@/app/s/[slug]/[locale]/cart/actions";

interface BuyAgainButtonProps {
  slug: string;
  locale: string;
  statusToken: string;
  label: string;
  pendingLabel: string;
  accessibleLabel?: string;
  errors: Record<BuyAgainState["error"], string>;
  className?: string;
}

export function BuyAgainButton({
  slug,
  locale,
  statusToken,
  label,
  pendingLabel,
  accessibleLabel,
  errors,
  className,
}: BuyAgainButtonProps) {
  const id = React.useId();
  const [state, formAction, isPending] =
    React.useActionState<BuyAgainState | null>(
      () => buyAgain(slug, locale, statusToken),
      null,
    );

  return (
    <form action={formAction} className="flex flex-col gap-1.5">
      <button
        type="submit"
        disabled={isPending}
        aria-label={accessibleLabel}
        aria-describedby={state ? `${id}-error` : undefined}
        className={cn(
          "inline-flex h-9 items-center justify-center rounded-(--s-radius-button) bg-(--s-background) px-3.5 text-sm/5 font-medium text-(--s-foreground) shadow-[inset_0_0_0_1px_var(--s-control-line)] transition-colors hover:bg-(--s-tile) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--s-ring) disabled:opacity-60",
          className,
        )}
      >
        {isPending ? pendingLabel : label}
      </button>
      {state ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-[13px]/5 text-(--s-error)"
        >
          {errors[state.error]}
        </p>
      ) : null}
    </form>
  );
}
