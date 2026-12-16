"use client";

import { Input } from "@skateshop/ui/components/input";
import { useState } from "react";

import { maxLineQuantity } from "@/lib/cart-limits";

import { useSettingsSection } from "./settings-save-form";

interface CheckoutLimitProps {
  initialLimit: number;
}

export function CheckoutLimit({ initialLimit }: CheckoutLimitProps) {
  const [limit, setLimit] = useState(String(initialLimit));
  const { state } = useSettingsSection(
    "Checkout",
    limit.trim() === "" || Number(limit) !== initialLimit,
  );
  const error = state.errors?.checkout;

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-sm leading-4.5 font-medium text-foreground">
          Checkout
        </h2>
        <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
          Stock is held for a buyer while they pay.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <label
            htmlFor="settings-line-quantity-limit"
            className="text-sm leading-4.5 font-medium text-foreground"
          >
            Limit per order
          </label>
          <p
            id="settings-line-quantity-limit-description"
            className="text-[0.8125rem] leading-4.5 text-muted-foreground"
          >
            The most of one item a buyer can put in an order, so one checkout
            can&apos;t hold all your stock. Buyers who want more are told to
            contact you.
          </p>
        </div>
        <Input
          id="settings-line-quantity-limit"
          name="lineQuantityLimit"
          type="number"
          inputMode="numeric"
          min={1}
          max={maxLineQuantity}
          step={1}
          required
          value={limit}
          onChange={(event) => setLimit(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            error
              ? "settings-line-quantity-limit-description settings-checkout-error"
              : "settings-line-quantity-limit-description"
          }
          className="w-full tabular-nums sm:w-28"
        />
      </div>

      {error ? (
        <p
          id="settings-checkout-error"
          className="border-t border-border px-5 py-3 text-[0.8125rem] leading-4.5 text-destructive"
        >
          {error}
        </p>
      ) : null}
    </section>
  );
}
