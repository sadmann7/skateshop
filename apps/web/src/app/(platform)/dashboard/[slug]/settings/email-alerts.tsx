"use client";

import { Button } from "@skateshop/ui/components/button";
import { Input } from "@skateshop/ui/components/input";
import { Switch } from "@skateshop/ui/components/switch";
import { cn } from "@skateshop/ui/lib/utils";
import { useActionState, useId, useState } from "react";

import { describeLowStockAlert, maxLowStockLevel } from "@/lib/low-stock";

import {
  type EmailAlertsState,
  updateEmailAlertsAction,
} from "./email-alerts-actions";

interface EmailAlertsProps {
  slug: string;
  canRemind: boolean;
  initialValues: {
    hasAbandonedCartReminders: boolean;
    lowStockThreshold: number | null;
  };
}

const defaultThreshold = "5";
const stripeCheckoutSettingsUrl =
  "https://dashboard.stripe.com/settings/checkout";

export function EmailAlerts({
  slug,
  canRemind,
  initialValues,
}: EmailAlertsProps) {
  const id = useId();
  const [state, formAction, isPending] = useActionState(
    (previous: EmailAlertsState, formData: FormData) =>
      updateEmailAlertsAction(slug, previous, formData),
    {},
  );
  const [hasReminders, setHasReminders] = useState(
    initialValues.hasAbandonedCartReminders,
  );
  const [hasLowStock, setHasLowStock] = useState(
    initialValues.lowStockThreshold !== null,
  );
  const initialThreshold = String(
    initialValues.lowStockThreshold ?? defaultThreshold,
  );
  const [threshold, setThreshold] = useState(initialThreshold);
  const isDirty =
    hasReminders !== initialValues.hasAbandonedCartReminders ||
    hasLowStock !== (initialValues.lowStockThreshold !== null) ||
    (hasLowStock && threshold !== initialThreshold);

  return (
    <form
      action={formAction}
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-sm leading-4.5 font-medium text-foreground">
          Emails
        </h2>
        <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
          Extra emails your store sends besides order updates.
        </p>
      </div>

      <div className="divide-y divide-border">
        <div className="flex items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex min-w-0 flex-col gap-0.5">
            <label
              htmlFor={`${id}-reminders`}
              className="text-sm leading-4.5 font-medium text-foreground"
            >
              Abandoned cart reminders
            </label>
            <p
              id={`${id}-reminders-description`}
              className="text-[0.8125rem] leading-4.5 text-muted-foreground"
            >
              {canRemind ? (
                <>
                  Checkout asks buyers if they want marketing emails. Those who
                  say yes and don&apos;t pay get one reminder with a link back
                  to their cart. Stripe asks only after you{" "}
                  <a
                    href={stripeCheckoutSettingsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-foreground underline underline-offset-2"
                  >
                    accept its terms for promotional emails
                  </a>
                  .
                </>
              ) : (
                "Stripe asks buyers for consent to marketing emails only for stores in the US, so reminders aren't available for your store."
              )}
            </p>
          </div>
          <input
            type="hidden"
            name="hasAbandonedCartReminders"
            value={String(hasReminders)}
          />
          <Switch
            id={`${id}-reminders`}
            aria-describedby={`${id}-reminders-description`}
            checked={hasReminders}
            disabled={!canRemind && !hasReminders}
            onCheckedChange={setHasReminders}
          />
        </div>

        <div className="flex flex-col gap-3 px-5 py-3.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-0.5">
              <label
                htmlFor={`${id}-low-stock`}
                className="text-sm leading-4.5 font-medium text-foreground"
              >
                Low-stock emails
              </label>
              <p
                id={`${id}-low-stock-description`}
                className="text-[0.8125rem] leading-4.5 text-muted-foreground"
              >
                Email you when a sale takes a product below the level you set.
              </p>
            </div>
            <input
              type="hidden"
              name="hasLowStockAlerts"
              value={String(hasLowStock)}
            />
            <Switch
              id={`${id}-low-stock`}
              aria-describedby={`${id}-low-stock-description`}
              checked={hasLowStock}
              onCheckedChange={setHasLowStock}
            />
          </div>
          {hasLowStock ? (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <label
                htmlFor={`${id}-threshold`}
                className="text-[0.8125rem] leading-4.5 text-muted-foreground"
              >
                Email me when stock drops below
              </label>
              <Input
                id={`${id}-threshold`}
                name="lowStockThreshold"
                type="number"
                inputMode="numeric"
                min={1}
                max={maxLowStockLevel}
                step={1}
                required
                value={threshold}
                onChange={(event) => setThreshold(event.target.value)}
                aria-describedby={`${id}-threshold-description`}
                className="w-full tabular-nums sm:w-28"
              />
              <p
                id={`${id}-threshold-description`}
                aria-live="polite"
                className="basis-full text-[0.8125rem] leading-4.5 text-muted-foreground"
              >
                {describeLowStockAlert(threshold)}
              </p>
            </div>
          ) : null}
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
                ? "Email settings saved."
                : "All changes saved."}
        </p>
        <Button type="submit" size="sm" disabled={isPending || !isDirty}>
          {isPending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
