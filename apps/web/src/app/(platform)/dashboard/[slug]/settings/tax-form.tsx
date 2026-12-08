"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@skateshop/ui/components/select";
import { Switch } from "@skateshop/ui/components/switch";
import { cn } from "@skateshop/ui/lib/utils";
import { ArrowUpRightIcon } from "lucide-react";
import Link from "next/link";
import { useActionState, useId, useState } from "react";

import { type StripeTaxStatus, taxCodes } from "@/lib/tax";

import { type TaxSettingsState, updateTaxSettingsAction } from "./tax-actions";

interface TaxFormProps {
  slug: string;
  status: StripeTaxStatus | "noAccount";
  stripeTaxUrl: string;
  isTaxIncluded: boolean;
  initialValues: { isTaxEnabled: boolean; taxCode: string };
}

const statusCopy: Record<
  TaxFormProps["status"],
  { label: string; description: string; dot: string }
> = {
  ready: {
    label: "Ready in Stripe",
    description: "Stripe Tax has your business address and a registration.",
    dot: "bg-success",
  },
  needsSetup: {
    label: "Not set up in Stripe",
    description:
      "Add your business address and where you're registered to collect tax in Stripe, then come back to turn it on.",
    dot: "bg-warning",
  },
  unknown: {
    label: "Couldn't check Stripe",
    description: "Reload the page to try again.",
    dot: "bg-muted-foreground",
  },
  noAccount: {
    label: "Payments not set up",
    description: "Tax runs through your Stripe account, so connect it first.",
    dot: "bg-muted-foreground",
  },
};

export function TaxForm({
  slug,
  status,
  stripeTaxUrl,
  isTaxIncluded,
  initialValues,
}: TaxFormProps) {
  const id = useId();
  const [state, formAction, isPending] = useActionState(
    (previous: TaxSettingsState, formData: FormData) =>
      updateTaxSettingsAction(slug, previous, formData),
    {},
  );
  const [isTaxEnabled, setIsTaxEnabled] = useState(initialValues.isTaxEnabled);
  const [taxCode, setTaxCode] = useState(initialValues.taxCode);
  const isDirty =
    isTaxEnabled !== initialValues.isTaxEnabled ||
    taxCode !== initialValues.taxCode;
  const canTurnOn = status === "ready" || initialValues.isTaxEnabled;
  const copy = statusCopy[status];

  return (
    <form
      action={formAction}
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-sm leading-4.5 font-medium text-foreground">Tax</h2>
        <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
          Stripe works out the tax from the buyer&apos;s address at checkout.
        </p>
      </div>

      <div className="divide-y divide-border">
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
              {copy.description}
            </p>
          </div>
          {status === "needsSetup" || status === "ready" ? (
            <Button
              variant="outline"
              size="sm"
              render={
                <a href={stripeTaxUrl} target="_blank" rel="noreferrer" />
              }
            >
              {status === "ready" ? "Open in Stripe" : "Finish in Stripe"}
              <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
            </Button>
          ) : status === "noAccount" ? (
            <Button
              variant="outline"
              size="sm"
              render={<Link href={`/dashboard/${slug}/payments`} />}
            >
              Set up payments
            </Button>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex min-w-0 flex-col gap-0.5">
            <label
              htmlFor={`${id}-enabled`}
              className="text-sm leading-4.5 font-medium text-foreground"
            >
              Charge tax at checkout
            </label>
            <p
              id={`${id}-enabled-description`}
              className="text-[0.8125rem] leading-4.5 text-muted-foreground"
            >
              {isTaxIncluded
                ? "Your prices include it, so buyers pay the same total."
                : "It's added on top of your prices."}
            </p>
          </div>
          <input
            type="hidden"
            name="isTaxEnabled"
            value={String(isTaxEnabled)}
          />
          <Switch
            id={`${id}-enabled`}
            aria-describedby={`${id}-enabled-description`}
            checked={isTaxEnabled}
            disabled={!canTurnOn && !isTaxEnabled}
            onCheckedChange={setIsTaxEnabled}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5">
          <div className="flex min-w-0 flex-col gap-0.5">
            <label
              htmlFor={`${id}-code`}
              className="text-sm leading-4.5 font-medium text-foreground"
            >
              What you sell
            </label>
            <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
              Tells Stripe which rates apply to your products.
            </p>
          </div>
          <Select
            name="taxCode"
            items={[...taxCodes]}
            value={taxCode}
            onValueChange={(value) => {
              if (typeof value === "string") setTaxCode(value);
            }}
          >
            <SelectTrigger id={`${id}-code`} className="w-full sm:w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {taxCodes.map((code) => (
                  <SelectItem key={code.value} value={code.value}>
                    {code.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3">
        <p
          role="status"
          aria-live="polite"
          className={cn(
            "text-[0.8125rem] leading-4.5",
            state.error ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {state.error
            ? state.error
            : isDirty
              ? "Unsaved changes"
              : state.savedAt
                ? "Tax settings saved."
                : "All changes saved."}
        </p>
        <Button type="submit" size="sm" disabled={isPending || !isDirty}>
          {isPending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
