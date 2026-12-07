"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";
import { TruckIcon } from "lucide-react";
import { useActionState, useId } from "react";

import {
  markOrderShippedAction,
  type MarkShippedState,
} from "../shipping-actions";

interface ShipOrderFormProps {
  slug: string;
  orderId: string;
  isShipped: boolean;
  trackingNumber: string | null;
}

export function ShipOrderForm({
  slug,
  orderId,
  isShipped,
  trackingNumber,
}: ShipOrderFormProps) {
  const [state, formAction, isPending] = useActionState(
    markOrderShippedAction.bind(null, slug, orderId),
    {} satisfies MarkShippedState,
  );
  const id = useId();

  return (
    <form
      action={formAction}
      aria-labelledby={`${id}-title`}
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
          <h2
            id={`${id}-title`}
            className="text-sm leading-4.5 font-medium text-foreground"
          >
            {isShipped ? "Shipped" : "Ready to ship"}
          </h2>
          <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
            {isShipped
              ? "The buyer sees the tracking number on their order page."
              : "Mark it shipped once it's on its way. The buyer sees the tracking number on their order page."}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field data-invalid={state.error ? true : undefined} className="flex-1">
          <FieldLabel htmlFor={`${id}-tracking`}>
            Tracking number{" "}
            <span className="font-normal text-muted-foreground">
              (optional)
            </span>
          </FieldLabel>
          <Input
            key={trackingNumber ?? ""}
            id={`${id}-tracking`}
            name="trackingNumber"
            maxLength={100}
            autoComplete="off"
            spellCheck={false}
            dir="ltr"
            placeholder="1Z999AA10123456784"
            defaultValue={trackingNumber ?? ""}
            aria-invalid={state.error ? true : undefined}
            aria-describedby={state.error ? `${id}-error` : undefined}
            className="font-mono"
          />
        </Field>
        <Button
          type="submit"
          variant={isShipped ? "outline" : "default"}
          disabled={isPending}
        >
          {isShipped ? "Save tracking" : "Mark as shipped"}
        </Button>
      </div>
      <FieldError id={`${id}-error`}>{state.error}</FieldError>
      <FieldDescription role="status" className="sr-only">
        {state.shippedAt && !isPending ? "Shipping details saved." : ""}
      </FieldDescription>
    </form>
  );
}
