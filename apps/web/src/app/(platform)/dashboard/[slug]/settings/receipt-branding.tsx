"use client";

import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import { ArrowUpRightIcon } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";

import type { ReceiptBrandingStatus } from "@/lib/receipt-branding";

import {
  copyReceiptBrandingAction,
  type ReceiptBrandingState,
} from "./receipt-branding-actions";

interface ReceiptBrandingProps {
  slug: string;
  canManagePayments: boolean;
  branding: ReceiptBrandingStatus;
  stripeDashboardUrl: string | null;
}

const statusCopy: Record<
  ReceiptBrandingStatus["status"],
  { label: string; description: string; dot: string }
> = {
  ready: {
    label: "Not on receipts yet",
    description:
      "Copy your logo and accent to Stripe. Anything you already set there stays as it is.",
    dot: "bg-warning",
  },
  set: {
    label: "Set in Stripe",
    description:
      "Receipts use the branding in your Stripe account. Change it there.",
    dot: "bg-success",
  },
  nothingToCopy: {
    label: "No logo or accent",
    description: "Add a logo or an accent above to use them on receipts.",
    dot: "bg-muted-foreground",
  },
  shared: {
    label: "Shared Stripe account",
    description:
      "Another store uses this Stripe account, so its branding stays as it is.",
    dot: "bg-muted-foreground",
  },
  noAccount: {
    label: "Payments not set up",
    description: "Receipts come from your Stripe account, so connect it first.",
    dot: "bg-muted-foreground",
  },
  unknown: {
    label: "Couldn't check Stripe",
    description: "Reload the page to try again.",
    dot: "bg-muted-foreground",
  },
};

export function ReceiptBranding({
  slug,
  canManagePayments,
  branding,
  stripeDashboardUrl,
}: ReceiptBrandingProps) {
  const [state, formAction, isPending] = useActionState(
    (_previous: ReceiptBrandingState) => copyReceiptBrandingAction(slug),
    {},
  );
  const isCopied = Boolean(state.savedAt) && branding.status === "set";
  const copy = statusCopy[branding.status];

  return (
    <form
      action={formAction}
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-sm leading-4.5 font-medium text-foreground">
          Receipts
        </h2>
        <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
          Checkout shows your logo and accent. Stripe&apos;s receipts use the
          branding in your Stripe account.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="inline-flex items-center gap-1.5 text-sm leading-4.5 font-medium text-foreground">
            <span
              aria-hidden="true"
              className={cn("size-1.5 shrink-0 rounded-full", copy.dot)}
            />
            {copy.label}
          </p>
          <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
            {branding.status === "noAccount" && !canManagePayments
              ? "Receipts come from the store's Stripe account, and only its owner can connect it."
              : copy.description}
          </p>
        </div>
        {branding.status === "ready" ? (
          <Button type="submit" size="sm" disabled={isPending}>
            {isPending ? "Copying…" : "Use on receipts"}
          </Button>
        ) : branding.status === "set" && stripeDashboardUrl ? (
          <Button
            variant="outline"
            size="sm"
            render={
              <a href={stripeDashboardUrl} target="_blank" rel="noreferrer" />
            }
          >
            Open in Stripe
            <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
          </Button>
        ) : branding.status === "noAccount" && canManagePayments ? (
          <Button
            variant="outline"
            size="sm"
            render={<Link href={`/dashboard/${slug}/payments`} />}
          >
            Set up payments
          </Button>
        ) : null}
      </div>

      <p
        role="status"
        aria-live="polite"
        className={cn(
          "border-t border-border px-5 py-3 text-[0.8125rem] leading-4.5 empty:border-0 empty:p-0",
          state.error ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {state.error ?? (isCopied ? "Copied to Stripe." : null)}
      </p>
    </form>
  );
}
