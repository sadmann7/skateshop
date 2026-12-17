"use client";

import { Button } from "@skateshop/ui/components/button";
import { useActionState } from "react";

import { acceptInviteAction, type AcceptInviteState } from "./actions";

export function AcceptInviteForm({
  token,
  storeName,
}: {
  token: string;
  storeName: string;
}) {
  const [state, formAction, isPending] = useActionState<AcceptInviteState>(
    (previous) => acceptInviteAction(token, previous),
    {},
  );

  return (
    <form action={formAction} className="flex flex-col items-start gap-3">
      <Button type="submit" disabled={isPending}>
        {isPending ? "Joining…" : `Join ${storeName}`}
      </Button>
      {state.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
