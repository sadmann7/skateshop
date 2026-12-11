"use client";

import {
  RadioGroup,
  RadioGroupItem,
} from "@skateshop/ui/components/radio-group";
import { useId, useOptimistic, useState, useTransition } from "react";

import { type CartBehavior, updateCartBehaviorAction } from "./actions";

const options = [
  {
    value: "sheet",
    name: "Open cart sheet",
    description:
      "Adding a product slides the cart in from the side, so buyers can change quantities or check out without leaving the page.",
  },
  {
    value: "count",
    name: "Update the count only",
    description:
      "Adding a product only updates the count on the cart icon. Buyers open the cart sheet from the icon.",
  },
] as const satisfies readonly {
  value: CartBehavior;
  name: string;
  description: string;
}[];

interface CartBehaviorFormProps {
  slug: string;
  initialValue: CartBehavior;
}

export function CartBehaviorForm({
  slug,
  initialValue,
}: CartBehaviorFormProps) {
  const id = useId();
  const [saved, setSaved] = useState(initialValue);
  const [value, setOptimisticValue] = useOptimistic(saved);
  const [status, setStatus] = useState<{ error?: string; isSaved?: boolean }>(
    {},
  );
  const [isPending, startTransition] = useTransition();

  function save(next: CartBehavior) {
    startTransition(async () => {
      setOptimisticValue(next);
      const result = await updateCartBehaviorAction(slug, next);
      if (result.error) {
        setStatus({ error: result.error });
        return;
      }
      setSaved(next);
      setStatus({ isSaved: true });
    });
  }

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-5 py-4">
        <h2
          id={`${id}-title`}
          className="text-sm leading-4.5 font-medium text-foreground"
        >
          Adding to cart
        </h2>
        <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
          What buyers see after they add a product.
        </p>
      </div>
      <div className="px-5 py-4">
        <RadioGroup
          aria-labelledby={`${id}-title`}
          value={value}
          onValueChange={(next) => {
            const option = options.find((item) => item.value === next);
            if (option && option.value !== value) save(option.value);
          }}
          className="gap-2"
        >
          {options.map((option) => (
            <label
              key={option.value}
              className="flex cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 shadow-[0_0_0_1px_oklch(0_0_0/8%)] has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-data-checked:shadow-[inset_0_0_0_1.5px_var(--foreground)] dark:shadow-[inset_0_0_0_1px_oklch(1_0_0/8%)] dark:has-data-checked:shadow-[inset_0_0_0_1.5px_var(--foreground)]"
            >
              <RadioGroupItem
                value={option.value}
                className="mt-0.5 border-[1.5px] border-[oklch(0.715_0_0)] after:hidden dark:border-[oklch(0.475_0_0)] dark:bg-transparent data-checked:border-foreground data-checked:bg-transparent dark:data-checked:border-foreground dark:data-checked:bg-transparent [&_span_span]:bg-foreground"
              />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex items-center gap-1.5 text-[13px]/5 font-medium">
                  {option.name}
                  {option.value === "sheet" ? (
                    <span className="inline-flex h-4.5 items-center rounded-sm bg-secondary px-1.5 text-[11px]/4.5 font-medium text-soft-foreground">
                      Default
                    </span>
                  ) : null}
                </span>
                <span className="text-xs/4 text-muted-foreground">
                  {option.description}
                </span>
              </span>
            </label>
          ))}
        </RadioGroup>
      </div>
      <p
        role="status"
        className={
          status.error
            ? "border-t border-border px-5 py-3 text-[0.8125rem] leading-4.5 text-destructive"
            : "border-t border-border px-5 py-3 text-[0.8125rem] leading-4.5 text-muted-foreground"
        }
      >
        {isPending
          ? "Saving…"
          : status.error
            ? status.error
            : status.isSaved
              ? "Saved."
              : "Changes save right away."}
      </p>
    </section>
  );
}
