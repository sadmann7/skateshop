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
import { useState } from "react";

import { type StripeTaxStatus, taxCodes } from "@/lib/tax";

import { useSettingsSection } from "./settings-save-form";

interface TaxFormProps {
  slug: string;
  canManagePayments: boolean;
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
  canManagePayments,
  status,
  stripeTaxUrl,
  isTaxIncluded,
  initialValues,
}: TaxFormProps) {
  const [isTaxEnabled, setIsTaxEnabled] = useState(initialValues.isTaxEnabled);
  const [taxCode, setTaxCode] = useState(initialValues.taxCode);
  const isDirty =
    isTaxEnabled !== initialValues.isTaxEnabled ||
    taxCode !== initialValues.taxCode;
  const { state } = useSettingsSection("Tax", isDirty);
  const error = state.errors?.tax;
  const canTurnOn = status === "ready" || initialValues.isTaxEnabled;
  const copy = statusCopy[status];

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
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
              {status === "noAccount" && !canManagePayments
                ? "Tax runs through the store's Stripe account, and only its owner can connect it."
                : copy.description}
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
          ) : status === "noAccount" && canManagePayments ? (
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
              htmlFor="settings-tax-enabled"
              className="text-sm leading-4.5 font-medium text-foreground"
            >
              Charge tax at checkout
            </label>
            <p
              id="settings-tax-enabled-description"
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
            id="settings-tax-enabled"
            aria-invalid={error ? true : undefined}
            aria-describedby={
              error
                ? "settings-tax-enabled-description settings-tax-error"
                : "settings-tax-enabled-description"
            }
            checked={isTaxEnabled}
            disabled={!canTurnOn && !isTaxEnabled}
            onCheckedChange={setIsTaxEnabled}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5">
          <div className="flex min-w-0 flex-col gap-0.5">
            <label
              htmlFor="settings-tax-code"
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
            <SelectTrigger id="settings-tax-code" className="w-full sm:w-56">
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

      {error ? (
        <p
          id="settings-tax-error"
          className="border-t border-border px-5 py-3 text-[0.8125rem] leading-4.5 text-destructive"
        >
          {error}
        </p>
      ) : null}
    </section>
  );
}
