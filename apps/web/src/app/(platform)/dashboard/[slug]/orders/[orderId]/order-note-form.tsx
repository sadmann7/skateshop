"use client";

import { Button } from "@skateshop/ui/components/button";
import { Textarea } from "@skateshop/ui/components/textarea";
import { useActionState, useId, useState } from "react";

import { type AddNoteState, addOrderNoteAction } from "../note-actions";

interface OrderNoteFormProps {
  slug: string;
  orderId: string;
  maxLength: number;
}

export function OrderNoteForm({
  slug,
  orderId,
  maxLength,
}: OrderNoteFormProps) {
  const [note, setNote] = useState("");
  const [state, formAction, isPending] = useActionState(
    async (previous: AddNoteState, formData: FormData) => {
      const next = await addOrderNoteAction(slug, orderId, previous, formData);
      if (next.addedAt) setNote("");
      return next;
    },
    {} satisfies AddNoteState,
  );
  const id = useId();
  const isEmpty = note.trim() === "";

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (isPending || isEmpty) event.preventDefault();
      }}
      className="flex flex-col rounded-lg border border-input bg-card transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30"
    >
      <label htmlFor={`${id}-note`} className="sr-only">
        Private note
      </label>
      <Textarea
        id={`${id}-note`}
        name="note"
        value={note}
        maxLength={maxLength}
        onChange={(event) => setNote(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }}
        placeholder="Buyer asked to swap the wheels for 54mm."
        aria-describedby={`${id}-hint`}
        aria-invalid={state.error ? true : undefined}
        className="min-h-14 resize-none border-0 bg-transparent focus-visible:ring-0 dark:bg-transparent"
      />
      <div className="flex items-center justify-between gap-3 px-3 pb-2">
        <p
          id={`${id}-hint`}
          className="text-xs leading-4 text-muted-foreground"
        >
          Only you see notes. Buyers never do.
        </p>
        <Button
          type="submit"
          size="sm"
          variant="outline"
          aria-disabled={isPending || isEmpty || undefined}
          className="aria-disabled:opacity-60"
        >
          {isPending ? "Adding…" : "Add note"}
        </Button>
      </div>
      {state.error ? (
        <p role="alert" className="px-3 pb-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
