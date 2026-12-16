"use client";

import type { WebhookEventType } from "@skateshop/db/schema";

import { Button } from "@skateshop/ui/components/button";
import { Checkbox } from "@skateshop/ui/components/checkbox";
import {
  DialogClose,
  DialogDescription,
  DialogTitle,
} from "@skateshop/ui/components/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";
import { startTransition, useActionState, useId } from "react";

import { webhookEventGroups } from "@/lib/webhook-events";

import {
  createEndpointAction,
  type EndpointFormState,
  updateEndpointAction,
} from "./actions";

export const dialogClassName =
  "fixed inset-0 m-auto h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl bg-popover p-6 text-foreground shadow-edge-popover transition-[opacity,scale] duration-150 data-ending-style:scale-96 data-starting-style:scale-96 motion-reduce:transition-none";

interface EndpointFormProps {
  slug: string;
  endpoint?: {
    id: string;
    url: string;
    description: string | null;
    events: WebhookEventType[];
  };
  onSaved?: () => void;
}

export function EndpointForm({ slug, endpoint, onSaved }: EndpointFormProps) {
  const id = useId();
  const [state, formAction, isPending] = useActionState<
    EndpointFormState,
    FormData
  >(async (previous, formData) => {
    const next = endpoint
      ? await updateEndpointAction(slug, endpoint.id, previous, formData)
      : await createEndpointAction(slug, previous, formData);
    if (next.savedAt) onSaved?.();
    return next;
  }, {});
  const errors = state.errors ?? {};

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (isPending) return;
        const formData = new FormData(event.currentTarget);
        // Calling the action outside the form's action prop keeps what the owner typed when it returns errors.
        startTransition(() => formAction(formData));
      }}
      className="flex flex-col gap-5"
      noValidate
    >
      <div className="flex flex-col gap-1 text-start">
        <DialogTitle className="text-base leading-6 font-medium text-foreground">
          {endpoint ? "Edit endpoint" : "Add endpoint"}
        </DialogTitle>
        <DialogDescription className="text-sm leading-5 text-muted-foreground">
          Events are sent to this URL as signed POST requests.
        </DialogDescription>
      </div>

      <Field data-invalid={errors.url ? true : undefined}>
        <FieldLabel htmlFor={`${id}-url`}>URL</FieldLabel>
        <Input
          id={`${id}-url`}
          name="url"
          type="url"
          inputMode="url"
          dir="ltr"
          autoComplete="off"
          defaultValue={endpoint?.url}
          placeholder="https://example.com/webhooks/skateshop"
          aria-invalid={errors.url ? true : undefined}
          aria-describedby={errors.url ? `${id}-url-error` : undefined}
        />
        <FieldError id={`${id}-url-error`}>{errors.url}</FieldError>
      </Field>

      <Field>
        <FieldLabel htmlFor={`${id}-description`}>Description</FieldLabel>
        <Input
          id={`${id}-description`}
          name="description"
          maxLength={100}
          autoComplete="off"
          defaultValue={endpoint?.description ?? ""}
          placeholder="Mailing list sync"
          aria-describedby={`${id}-description-help`}
        />
        <FieldDescription id={`${id}-description-help`}>
          Optional. Only you see it.
        </FieldDescription>
      </Field>

      <fieldset
        className="flex flex-col gap-2"
        aria-describedby={errors.events ? `${id}-events-error` : undefined}
      >
        <legend className="mb-2 text-sm leading-4.5 font-medium text-foreground">
          Events
        </legend>
        {webhookEventGroups.map((group) => (
          <div
            key={group.label}
            className="overflow-hidden rounded-lg border border-border"
          >
            <p className="border-b border-border bg-muted/50 px-3 py-1.5 text-xs leading-4 text-muted-foreground">
              {group.label}
            </p>
            {group.events.map((event) => (
              <label
                key={event.type}
                className="flex cursor-pointer items-start gap-3 border-b border-border px-3 py-2.5 last:border-b-0"
              >
                <Checkbox
                  name="events"
                  value={event.type}
                  defaultChecked={endpoint?.events.includes(event.type)}
                  className="mt-0.5"
                />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span
                    dir="ltr"
                    className="self-start font-mono text-xs leading-4.5 text-foreground"
                  >
                    {event.type}
                  </span>
                  <span className="text-[0.8125rem] leading-4.5 text-muted-foreground">
                    {event.description}
                  </span>
                </span>
              </label>
            ))}
          </div>
        ))}
        <FieldError id={`${id}-events-error`}>{errors.events}</FieldError>
      </fieldset>

      {errors.form ? (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <DialogClose
          render={<Button type="button" variant="outline" size="sm" />}
        >
          Cancel
        </DialogClose>
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? "Saving…" : endpoint ? "Save endpoint" : "Add endpoint"}
        </Button>
      </div>
    </form>
  );
}
