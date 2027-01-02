"use client";

import { Button } from "@skateshop/ui/components/button";
import { Input } from "@skateshop/ui/components/input";
import { Switch } from "@skateshop/ui/components/switch";
import { useActionState, useState } from "react";

import { formatGiftCardAmountsInput } from "@/lib/gift-cards";

import {
  type GiftCardSettingsState,
  saveGiftCardSettingsAction,
} from "./actions";

interface GiftCardSettingsProps {
  slug: string;
  currency: string;
  hasGiftCards: boolean;
  amounts: number[];
  canSell: boolean;
  canManagePayments: boolean;
}

export function GiftCardSettings({
  slug,
  currency,
  hasGiftCards: initialHasGiftCards,
  amounts: initialAmounts,
  canSell,
  canManagePayments,
}: GiftCardSettingsProps) {
  const initialText = formatGiftCardAmountsInput(initialAmounts, currency);
  const [hasGiftCards, setHasGiftCards] = useState(initialHasGiftCards);
  const [amounts, setAmounts] = useState(initialText || "25 50 100");
  const [state, formAction, isPending] = useActionState(
    saveGiftCardSettingsAction.bind(null, slug),
    {} satisfies GiftCardSettingsState,
  );
  const isChanged =
    hasGiftCards !== initialHasGiftCards || amounts.trim() !== initialText;

  return (
    <form
      action={formAction}
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex items-center justify-between gap-4 px-5 py-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <label
            htmlFor="gift-cards-on"
            className="text-sm leading-4.5 font-medium text-foreground"
          >
            Sell gift cards
          </label>
          <p
            id="gift-cards-on-description"
            className="text-[0.8125rem] leading-4.5 text-muted-foreground"
          >
            {canSell
              ? "Buyers pick an amount on your store's gift card page, and the recipient gets the code by email."
              : canManagePayments
                ? "Set up payments first. Gift cards are paid for through your store's Stripe account."
                : "Gift cards are paid for through the store's Stripe account, and only its owner can connect it."}
          </p>
        </div>
        <input type="hidden" name="hasGiftCards" value={String(hasGiftCards)} />
        <Switch
          id="gift-cards-on"
          aria-describedby="gift-cards-on-description"
          checked={hasGiftCards}
          disabled={!canSell && !hasGiftCards}
          onCheckedChange={setHasGiftCards}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border px-5 py-3.5">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <label
            htmlFor="gift-card-amounts"
            className="text-sm leading-4.5 font-medium text-foreground"
          >
            Amounts
          </label>
          <p
            id="gift-card-amounts-description"
            className="text-[0.8125rem] leading-4.5 text-muted-foreground"
          >
            Up to six, in {currency.toUpperCase()}, separated by spaces.
          </p>
        </div>
        <Input
          id="gift-card-amounts"
          name="amounts"
          inputMode="decimal"
          autoComplete="off"
          value={amounts}
          onChange={(event) => setAmounts(event.target.value)}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={
            state.error
              ? "gift-card-amounts-description gift-card-settings-error"
              : "gift-card-amounts-description"
          }
          className="w-full tabular-nums sm:w-56"
        />
      </div>

      <div className="flex items-center justify-end gap-3 border-t border-border px-5 py-3">
        <p
          id="gift-card-settings-error"
          aria-live="polite"
          className="me-auto text-[0.8125rem] leading-4.5 text-destructive"
        >
          {state.error ?? ""}
        </p>
        <Button type="submit" size="sm" disabled={!isChanged || isPending}>
          {isPending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
