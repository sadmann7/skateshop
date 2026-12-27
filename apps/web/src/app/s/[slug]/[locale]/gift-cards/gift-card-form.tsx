"use client";

import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import * as React from "react";

import {
  maxGiftCardMessageLength,
  maxGiftCardNameLength,
} from "@/lib/gift-card-checkout";

import { buyGiftCard, type GiftCardPurchaseState } from "./actions";

type ErrorKey = GiftCardPurchaseState["error"];

interface GiftCardFormProps {
  slug: string;
  locale: string;
  hasAccent: boolean;
  amounts: { value: number; label: string; buyLabel: string }[];
  isCanceled: boolean;
  labels: Record<
    | "amount"
    | "recipientEmail"
    | "recipientName"
    | "senderName"
    | "message"
    | "optional"
    | "messageHint"
    | "secure"
    | "canceled",
    string
  >;
  errors: Partial<Record<ErrorKey, string>>;
}

const fieldLabel =
  "text-[13px]/5 font-medium text-(--s-foreground) lg:text-sm/5";
const fieldInput =
  "w-full rounded-(--s-radius-button) border-0 bg-(--s-background) px-3 text-base/6 text-(--s-foreground) shadow-[inset_0_0_0_1px_var(--s-control-line)] transition-shadow outline-none placeholder:text-(--s-soft) focus-visible:shadow-[inset_0_0_0_1px_var(--s-foreground)] focus-visible:ring-2 focus-visible:ring-(--s-ring) aria-invalid:shadow-[inset_0_0_0_1px_var(--s-error)] lg:text-[15px]/6";

export function GiftCardForm({
  slug,
  locale,
  hasAccent,
  amounts,
  isCanceled,
  labels,
  errors,
}: GiftCardFormProps) {
  const id = React.useId();
  const [state, formAction, isPending] = React.useActionState(
    buyGiftCard.bind(null, slug, locale),
    null,
  );
  const [amount, setAmount] = React.useState(
    String(amounts[Math.min(1, amounts.length - 1)]?.value ?? ""),
  );
  const [values, setValues] = React.useState({
    recipientEmail: "",
    recipientName: "",
    senderName: "",
    message: "",
  });
  const error = state?.error ?? null;
  const fieldError = (
    key: ErrorKey,
    ...fields: (keyof typeof values | "amount")[]
  ) => (error === key ? fields : []);
  const invalid = new Set<string>([
    ...fieldError("amount", "amount"),
    ...fieldError("recipientEmail", "recipientEmail"),
    ...fieldError("nameTooLong", "recipientName", "senderName"),
    ...fieldError("messageTooLong", "message"),
  ]);
  const errorId = `${id}-error`;
  const formRef = React.useRef<HTMLFormElement>(null);
  React.useEffect(() => {
    if (!state?.error) return;
    const field = formRef.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"]',
    );
    const target = field?.matches("fieldset")
      ? field.querySelector<HTMLElement>("input:checked, input")
      : field;
    target?.focus();
  }, [state]);
  const selected = amounts.find((option) => String(option.value) === amount);

  const bind = (name: keyof typeof values) => ({
    id: `${id}-${name}`,
    name,
    value: values[name],
    "aria-invalid": invalid.has(name) ? true : undefined,
    "aria-describedby": invalid.has(name) ? errorId : undefined,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => setValues((current) => ({ ...current, [name]: event.target.value })),
  });

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="flex flex-col gap-5 rounded-(--s-radius-tile) bg-(--s-subtle) p-4 shadow-(--s-panel-ring) lg:gap-6 lg:p-6"
    >
      {isCanceled && !state ? (
        <p role="status" className="text-sm/5 text-(--s-body)">
          {labels.canceled}
        </p>
      ) : null}
      <fieldset
        aria-invalid={invalid.has("amount") ? true : undefined}
        className="flex flex-col gap-2"
      >
        <legend className={cn(fieldLabel, "mb-2")}>{labels.amount}</legend>
        <div className="grid grid-cols-2 gap-2 min-[420px]:grid-cols-3">
          {amounts.map((option) => (
            <label
              key={option.value}
              className="relative flex h-14 cursor-pointer items-center justify-center rounded-(--s-radius-button) bg-(--s-background) text-base/6 font-medium text-(--s-foreground) shadow-[inset_0_0_0_1px_var(--s-control-line)] outline-transparent transition-shadow has-checked:shadow-[inset_0_0_0_2px_var(--s-foreground)] has-focus-visible:ring-2 has-focus-visible:ring-(--s-ring) has-focus-visible:outline-2 forced-colors:border forced-colors:has-checked:bg-[Highlight] forced-colors:has-checked:text-[HighlightText] forced-colors:has-checked:forced-color-adjust-none"
            >
              <input
                type="radio"
                name="amount"
                value={option.value}
                checked={amount === String(option.value)}
                onChange={(event) => setAmount(event.target.value)}
                className="sr-only"
              />
              <bdi dir="ltr" className="tabular-nums">
                {option.label}
              </bdi>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-recipientEmail`} className={fieldLabel}>
          {labels.recipientEmail}
        </label>
        <input
          {...bind("recipientEmail")}
          type="email"
          dir="ltr"
          inputMode="email"
          autoComplete="off"
          spellCheck={false}
          maxLength={254}
          required
          className={cn(fieldInput, "h-11 lg:h-10 rtl:text-right")}
        />
      </div>

      <div className="grid gap-5 sm:grid-cols-2 sm:gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-recipientName`} className={fieldLabel}>
            {labels.recipientName}{" "}
            <span className="font-normal text-(--s-soft)">
              ({labels.optional})
            </span>
          </label>
          <input
            {...bind("recipientName")}
            type="text"
            autoComplete="off"
            maxLength={maxGiftCardNameLength}
            className={cn(fieldInput, "h-11 lg:h-10")}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-senderName`} className={fieldLabel}>
            {labels.senderName}{" "}
            <span className="font-normal text-(--s-soft)">
              ({labels.optional})
            </span>
          </label>
          <input
            {...bind("senderName")}
            type="text"
            autoComplete="name"
            maxLength={maxGiftCardNameLength}
            className={cn(fieldInput, "h-11 lg:h-10")}
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-message`} className={fieldLabel}>
          {labels.message}{" "}
          <span className="font-normal text-(--s-soft)">
            ({labels.optional})
          </span>
        </label>
        <textarea
          {...bind("message")}
          rows={3}
          maxLength={maxGiftCardMessageLength}
          aria-describedby={
            invalid.has("message")
              ? `${id}-message-hint ${errorId}`
              : `${id}-message-hint`
          }
          className={cn(fieldInput, "min-h-24 resize-y py-2.5")}
        />
        <p id={`${id}-message-hint`} className="text-xs/4 text-(--s-soft)">
          {labels.messageHint}
        </p>
      </div>

      {error ? (
        <p id={errorId} role="alert" className="text-sm/5 text-(--s-error)">
          {errors[error]}
        </p>
      ) : null}

      <div className="flex flex-col gap-3">
        <Button
          type="submit"
          disabled={isPending || !selected}
          style={
            hasAccent
              ? {
                  backgroundColor: "var(--store-accent)",
                  color: "var(--store-accent-foreground)",
                  boxShadow: "var(--s-accent-edge)",
                }
              : undefined
          }
          className={cn(
            "h-12 w-full rounded-(--s-radius-button) border-0 text-[15px]/5 font-medium transition-[background-color,opacity] duration-150 focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--s-ring) focus-visible:outline-solid lg:h-11 lg:text-base/6 forced-colors:border",
            hasAccent
              ? "hover:bg-(--store-accent-hover)!"
              : "bg-(--s-action) text-(--s-action-foreground) hover:bg-(--s-action-hover)",
          )}
        >
          {selected?.buyLabel ?? amounts[0]?.buyLabel}
        </Button>
        <p className="text-xs/4 text-(--s-soft)">{labels.secure}</p>
      </div>
    </form>
  );
}
