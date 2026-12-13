"use client";

import type { ShippingRateKind } from "@skateshop/db/schema";

import { Button } from "@skateshop/ui/components/button";
import { Field, FieldError, FieldLabel } from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";
import { useActionState, useEffect, useId, useState } from "react";

import type { StoreLanguage } from "@/lib/locales";

import { formatPriceInput } from "@/lib/product-form";

import { addShippingRateAction, type ShippingRateFormState } from "./actions";
import { RateKindField } from "./rate-kind-field";
import { RateNameTranslations } from "./rate-name-translations";

interface ShippingRateFormProps {
  slug: string;
  currency: string;
  languages: StoreLanguage[];
}

export function ShippingRateForm({
  slug,
  currency,
  languages,
}: ShippingRateFormProps) {
  const [state, formAction, isPending] = useActionState(
    addShippingRateAction.bind(null, slug),
    {} satisfies ShippingRateFormState,
  );
  const id = useId();
  const errors = state.errors ?? {};

  useEffect(() => {
    const invalid = state.errors?.name
      ? "name"
      : state.errors?.amount
        ? "amount"
        : null;
    if (invalid) document.getElementById(`${id}-${invalid}`)?.focus();
  }, [state, id]);

  return (
    <form
      action={formAction}
      noValidate
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-4 rounded-xl border bg-card p-5"
    >
      <h2 id={`${id}-title`} className="text-sm leading-4.5 font-medium">
        Add a rate
      </h2>
      <RateFields
        key={state.savedAt}
        id={id}
        currency={currency}
        languages={languages}
        errors={errors}
      />
      {errors.form ? (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      ) : null}
      <Button type="submit" disabled={isPending} className="self-start">
        Add rate
      </Button>
    </form>
  );
}

interface RateFieldsProps {
  id: string;
  currency: string;
  languages: StoreLanguage[];
  errors: NonNullable<ShippingRateFormState["errors"]>;
}

function RateFields({ id, currency, languages, errors }: RateFieldsProps) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState<ShippingRateKind>("delivery");
  const [translations, setTranslations] = useState<Record<string, string>>({});

  return (
    <div className="flex flex-col gap-4">
      <RateKindField value={kind} onValueChange={setKind} />
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <Field data-invalid={errors.name ? true : undefined}>
          <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
          <Input
            id={`${id}-name`}
            name="name"
            required
            maxLength={60}
            placeholder="Standard"
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? `${id}-name-error` : undefined}
          />
          <FieldError id={`${id}-name-error`}>{errors.name}</FieldError>
        </Field>
        <Field data-invalid={errors.amount ? true : undefined}>
          <FieldLabel htmlFor={`${id}-amount`}>
            Price ({currency.toUpperCase()})
          </FieldLabel>
          <Input
            id={`${id}-amount`}
            name="amount"
            required
            inputMode="decimal"
            placeholder={formatPriceInput(499, currency)}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            aria-invalid={errors.amount ? true : undefined}
            aria-describedby={errors.amount ? `${id}-amount-error` : undefined}
          />
          <FieldError id={`${id}-amount-error`}>{errors.amount}</FieldError>
        </Field>
      </div>
      <RateNameTranslations
        id={id}
        languages={languages}
        placeholder={name || "Standard"}
        values={translations}
        onValueChange={(locale, value) =>
          setTranslations((current) => ({ ...current, [locale]: value }))
        }
      />
    </div>
  );
}
