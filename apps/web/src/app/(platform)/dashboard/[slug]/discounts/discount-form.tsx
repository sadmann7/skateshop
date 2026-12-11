"use client";

import type { DiscountCodeListItem } from "@skateshop/db/discounts";

import { Button } from "@skateshop/ui/components/button";
import { DatePicker } from "@skateshop/ui/components/date-picker";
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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@skateshop/ui/components/input-group";
import {
  RadioGroup,
  RadioGroupItem,
} from "@skateshop/ui/components/radio-group";
import { type ChangeEvent, useActionState, useId, useState } from "react";

import type { DiscountField } from "@/lib/discount-codes";
import type { StoreLanguage } from "@/lib/locales";

import { getEndsOn } from "@/lib/discount-codes";
import { formatPriceInput } from "@/lib/product-form";

import {
  createDiscountAction,
  type DiscountFormState,
  updateDiscountAction,
} from "./actions";

interface DiscountFormProps {
  slug: string;
  currency: string;
  language?: StoreLanguage;
  discount?: DiscountCodeListItem;
  onSaved: () => void;
}

const fieldOrder: DiscountField[] = [
  "code",
  "value",
  "minimumAmount",
  "maxRedemptions",
  "endsOn",
];

function getInitialValues(
  currency: string,
  timeZone: string,
  discount?: DiscountCodeListItem,
) {
  if (!discount) {
    return {
      code: "",
      kind: "percent",
      value: "",
      minimumAmount: "",
      maxRedemptions: "",
      endsOn: "",
    };
  }
  return {
    code: discount.code,
    kind: discount.kind,
    value:
      discount.kind === "percent"
        ? String(discount.percentOff ?? "")
        : formatPriceInput(discount.amountOff ?? 0, currency),
    minimumAmount:
      discount.minimumAmount === null
        ? ""
        : formatPriceInput(discount.minimumAmount, currency),
    maxRedemptions:
      discount.maxRedemptions === null ? "" : String(discount.maxRedemptions),
    endsOn: discount.expiresAt ? getEndsOn(discount.expiresAt, timeZone) : "",
  };
}

export function DiscountForm({
  slug,
  currency,
  language,
  discount,
  onSaved,
}: DiscountFormProps) {
  const id = useId();
  const [timeZone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  const [today] = useState(() => getEndsOn(new Date(Date.now() + 1), timeZone));
  const [values, setValues] = useState(() =>
    getInitialValues(currency, timeZone, discount),
  );
  const [state, formAction, isPending] = useActionState(
    async (previous: DiscountFormState, formData: FormData) => {
      const next = discount
        ? await updateDiscountAction(slug, discount.id, previous, formData)
        : await createDiscountAction(slug, previous, formData);
      if (next.savedAt) onSaved();
      const invalid = fieldOrder.find((field) => next.errors?.[field]);
      if (invalid) {
        requestAnimationFrame(() =>
          document.getElementById(`${id}-${invalid}`)?.focus(),
        );
      }
      return next;
    },
    {},
  );
  const errors = state.errors ?? {};
  const currencyCode = currency.toUpperCase();

  function setValue(name: keyof typeof values, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  function fieldProps(name: DiscountField) {
    return {
      id: `${id}-${name}`,
      name,
      value: values[name],
      onChange: (event: ChangeEvent<HTMLInputElement>) =>
        setValue(name, event.target.value),
      "aria-invalid": errors[name] ? true : undefined,
      "aria-describedby": errors[name]
        ? `${id}-${name}-error`
        : `${id}-${name}-description`,
    };
  }

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col gap-1 text-start">
        <DialogTitle className="text-base leading-6 font-medium text-foreground">
          {discount ? `Edit ${discount.code}` : "New discount code"}
        </DialogTitle>
        <DialogDescription className="text-sm leading-5 text-muted-foreground">
          {discount
            ? discount.uses > 0
              ? `Saving replaces the code in Stripe. ${discount.uses === 1 ? "The order that already used it counts" : `The ${discount.uses} orders that already used it count`} toward the limit.`
              : "Saving replaces the code in Stripe with these terms."
            : "Buyers enter it in their cart, and Stripe takes the discount off their order."}
        </DialogDescription>
      </div>

      <input type="hidden" name="timeZone" value={timeZone} />

      <Field data-invalid={errors.code ? true : undefined}>
        <FieldLabel htmlFor={`${id}-code`}>Code</FieldLabel>
        <Input
          {...fieldProps("code")}
          required
          maxLength={32}
          autoComplete="off"
          spellCheck={false}
          placeholder="SPRING20"
          className="font-mono uppercase placeholder:normal-case"
        />
        <FieldDescription id={`${id}-code-description`}>
          Letters, numbers or dashes.
        </FieldDescription>
        <FieldError id={`${id}-code-error`}>{errors.code}</FieldError>
      </Field>

      <div className="flex flex-col gap-3">
        <RadioGroup
          name="kind"
          value={values.kind}
          onValueChange={(value) => setValue("kind", String(value))}
          aria-label="Discount type"
          className="flex flex-wrap gap-x-5 gap-y-2"
        >
          <label className="flex items-center gap-2 text-sm text-foreground">
            <RadioGroupItem value="percent" />
            Percentage
          </label>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <RadioGroupItem value="amount" />
            Fixed amount
          </label>
        </RadioGroup>
        <Field data-invalid={errors.value ? true : undefined}>
          <FieldLabel htmlFor={`${id}-value`}>
            {values.kind === "percent" ? "Percentage off" : "Amount off"}
          </FieldLabel>
          <InputGroup className="h-9 sm:max-w-48">
            <InputGroupInput
              {...fieldProps("value")}
              required
              inputMode={values.kind === "percent" ? "numeric" : "decimal"}
              placeholder={
                values.kind === "percent"
                  ? "20"
                  : formatPriceInput(500, currency)
              }
              className="tabular-nums"
            />
            <InputGroupAddon align="inline-end">
              <InputGroupText>
                {values.kind === "percent" ? "%" : currencyCode}
              </InputGroupText>
            </InputGroupAddon>
          </InputGroup>
          <FieldDescription id={`${id}-value-description`} className="sr-only">
            {values.kind === "percent"
              ? "A whole number from 1 to 100."
              : `In ${currencyCode}, the store's currency.`}
          </FieldDescription>
          <FieldError id={`${id}-value-error`}>{errors.value}</FieldError>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={errors.minimumAmount ? true : undefined}>
          <FieldLabel htmlFor={`${id}-minimumAmount`}>
            Minimum order{" "}
            <span className="font-normal text-muted-foreground">optional</span>
          </FieldLabel>
          <InputGroup className="h-9">
            <InputGroupInput
              {...fieldProps("minimumAmount")}
              inputMode="decimal"
              placeholder={formatPriceInput(5000, currency)}
              className="tabular-nums"
            />
            <InputGroupAddon align="inline-end">
              <InputGroupText>{currencyCode}</InputGroupText>
            </InputGroupAddon>
          </InputGroup>
          <FieldDescription id={`${id}-minimumAmount-description`}>
            Before shipping.
          </FieldDescription>
          <FieldError id={`${id}-minimumAmount-error`}>
            {errors.minimumAmount}
          </FieldError>
        </Field>
        <Field data-invalid={errors.maxRedemptions ? true : undefined}>
          <FieldLabel htmlFor={`${id}-maxRedemptions`}>
            Usage limit{" "}
            <span className="font-normal text-muted-foreground">optional</span>
          </FieldLabel>
          <InputGroup className="h-9">
            <InputGroupInput
              {...fieldProps("maxRedemptions")}
              inputMode="numeric"
              placeholder="100"
              className="tabular-nums"
            />
            <InputGroupAddon align="inline-end">
              <InputGroupText>uses</InputGroupText>
            </InputGroupAddon>
          </InputGroup>
          <FieldDescription id={`${id}-maxRedemptions-description`}>
            Across all buyers.
          </FieldDescription>
          <FieldError id={`${id}-maxRedemptions-error`}>
            {errors.maxRedemptions}
          </FieldError>
        </Field>
      </div>

      <Field data-invalid={errors.endsOn ? true : undefined}>
        <FieldLabel id={`${id}-endsOn-label`} htmlFor={`${id}-endsOn`}>
          Last day{" "}
          <span className="font-normal text-muted-foreground">optional</span>
        </FieldLabel>
        <DatePicker
          id={`${id}-endsOn`}
          name="endsOn"
          value={values.endsOn || null}
          onValueChange={(value) => setValue("endsOn", value ?? "")}
          min={today}
          locale={language?.locale}
          dir={language?.direction}
          placeholder="No end date"
          clearLabel="Clear date"
          aria-labelledby={`${id}-endsOn-label`}
          aria-invalid={errors.endsOn ? true : undefined}
          aria-describedby={
            errors.endsOn ? `${id}-endsOn-error` : `${id}-endsOn-description`
          }
          className="sm:max-w-48"
        />
        <FieldDescription id={`${id}-endsOn-description`}>
          The code works until the end of this day. Leave it empty to keep it
          running.
        </FieldDescription>
        <FieldError id={`${id}-endsOn-error`}>{errors.endsOn}</FieldError>
      </Field>

      {errors.form ? (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button type="submit" disabled={isPending}>
          {discount ? "Save code" : "Create code"}
        </Button>
      </div>
    </form>
  );
}
