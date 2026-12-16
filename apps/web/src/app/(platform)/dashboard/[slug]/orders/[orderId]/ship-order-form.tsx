"use client";

import { Button } from "@skateshop/ui/components/button";
import { Field, FieldLabel } from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";
import { TruckIcon } from "lucide-react";
import { useActionState, useId, useState } from "react";

import type { MarkShippedState } from "../shipping-actions";

interface ShipOrderFormProps {
  action: (
    state: MarkShippedState,
    formData: FormData,
  ) => Promise<MarkShippedState>;
  isShipped: boolean;
  trackingNumber: string | null;
  headingLevel?: "h2" | "h3";
}

export function ShipOrderForm({
  action,
  isShipped,
  trackingNumber,
  headingLevel: Heading = "h2",
}: ShipOrderFormProps) {
  const [state, formAction, isPending] = useActionState(
    action,
    {} satisfies MarkShippedState,
  );
  const [tracking, setTracking] = useState(trackingNumber ?? "");
  const id = useId();

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (isPending) event.preventDefault();
      }}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
        >
          <TruckIcon className="size-4" />
        </span>
        <div className="flex flex-col gap-0.5">
          <Heading
            id={`${id}-title`}
            className="text-sm leading-4.5 font-medium text-foreground"
          >
            {isShipped ? "Shipped" : "Ready to ship"}
          </Heading>
          <p
            id={`${id}-description`}
            className="text-[0.8125rem] leading-4.5 text-muted-foreground"
          >
            {isShipped
              ? "The buyer's order page says it's on its way, with the tracking number if there is one."
              : "Mark it shipped once it's on its way. A refund after that doesn't put the stock back."}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field className="flex-1">
          <FieldLabel htmlFor={`${id}-tracking`}>
            Tracking number{" "}
            <span className="font-normal text-muted-foreground">
              (optional)
            </span>
          </FieldLabel>
          <Input
            id={`${id}-tracking`}
            name="trackingNumber"
            maxLength={100}
            autoComplete="off"
            spellCheck={false}
            dir="ltr"
            placeholder="1Z999AA10123456784"
            value={tracking}
            onChange={(event) => setTracking(event.target.value)}
            className="font-mono"
          />
        </Field>
        <Button
          type="submit"
          variant={isShipped ? "outline" : "default"}
          aria-disabled={isPending || undefined}
          className="aria-disabled:opacity-60"
        >
          {isPending
            ? "Saving…"
            : isShipped
              ? "Save tracking"
              : "Mark as shipped"}
        </Button>
      </div>
      {state.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {state.shippedAt &&
        !isPending &&
        tracking.trim() === (trackingNumber ?? "")
          ? "Saved."
          : ""}
      </p>
    </form>
  );
}
