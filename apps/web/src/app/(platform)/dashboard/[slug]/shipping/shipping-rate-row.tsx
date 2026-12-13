"use client";

import type { ShippingRateKind } from "@skateshop/db/schema";

import { Badge } from "@skateshop/ui/components/badge";
import { Button } from "@skateshop/ui/components/button";
import { Field, FieldError, FieldLabel } from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";
import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import type { StoreLanguage } from "@/lib/locales";

import { formatPriceInput } from "@/lib/product-form";

import {
  removeShippingRateAction,
  type ShippingRateFormState,
  updateShippingRateAction,
} from "./actions";
import { RateKindField } from "./rate-kind-field";
import { RateNameTranslations } from "./rate-name-translations";

interface ShippingRate {
  id: string;
  name: string;
  amount: number;
  kind: ShippingRateKind;
  translations: Record<string, string>;
}

interface ShippingRateRowProps {
  slug: string;
  currency: string;
  languages: StoreLanguage[];
  rate: ShippingRate;
  price: string;
}

export function ShippingRateRow({
  slug,
  currency,
  languages,
  rate,
  price,
}: ShippingRateRowProps) {
  const [isEditing, setIsEditing] = useState(false);
  const shouldFocusEdit = useRef(false);

  function closeEditor() {
    shouldFocusEdit.current = true;
    setIsEditing(false);
  }

  if (isEditing) {
    return (
      <li className="px-4 py-3">
        <RateEditor
          slug={slug}
          currency={currency}
          languages={languages}
          rate={rate}
          onClose={closeEditor}
        />
      </li>
    );
  }

  return (
    <li className="flex min-h-11 items-center justify-between gap-3 px-4 py-1.5">
      <span className="flex min-w-0 items-baseline gap-3 text-[0.8125rem] leading-4.5">
        <bdi title={rate.name} className="truncate font-medium text-foreground">
          {rate.name}
        </bdi>
        <span className="shrink-0 text-muted-foreground tabular-nums">
          {price}
        </span>
        {rate.kind === "pickup" ? (
          <Badge variant="secondary" className="shrink-0">
            Pickup
          </Badge>
        ) : null}
      </span>
      <span className="flex shrink-0 items-center gap-1">
        <Button
          ref={(node) => {
            if (node && shouldFocusEdit.current) {
              shouldFocusEdit.current = false;
              node.focus();
            }
          }}
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setIsEditing(true)}
        >
          Edit<span className="sr-only"> {rate.name}</span>
        </Button>
        <form action={removeShippingRateAction.bind(null, slug, rate.id)}>
          <Button type="submit" variant="ghost" size="sm">
            Remove<span className="sr-only"> {rate.name}</span>
          </Button>
        </form>
      </span>
    </li>
  );
}

interface RateEditorProps {
  slug: string;
  currency: string;
  languages: StoreLanguage[];
  rate: ShippingRate;
  onClose: () => void;
}

function RateEditor({
  slug,
  currency,
  languages,
  rate,
  onClose,
}: RateEditorProps) {
  const [state, formAction, isPending] = useActionState(
    async (previous: ShippingRateFormState, formData: FormData) => {
      const next = await updateShippingRateAction(
        slug,
        rate.id,
        previous,
        formData,
      );
      if (next.savedAt) startTransition(onClose);
      return next;
    },
    {},
  );
  const [kind, setKind] = useState(rate.kind);
  const [name, setName] = useState(rate.name);
  const [translations, setTranslations] = useState(rate.translations);
  const [amount, setAmount] = useState(formatPriceInput(rate.amount, currency));
  const id = useId();
  const hasFocusedName = useRef(false);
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
      aria-label={`Edit ${rate.name}`}
      onSubmit={(event) => {
        if (isPending) event.preventDefault();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !isPending) {
          event.preventDefault();
          onClose();
        }
      }}
      className="flex flex-col gap-3"
    >
      <RateKindField value={kind} onValueChange={setKind} />
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <Field data-invalid={errors.name ? true : undefined}>
          <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
          <Input
            ref={(node) => {
              if (node && !hasFocusedName.current) {
                hasFocusedName.current = true;
                node.focus();
                node.select();
              }
            }}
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
            className="tabular-nums"
            aria-invalid={errors.amount ? true : undefined}
            aria-describedby={errors.amount ? `${id}-amount-error` : undefined}
          />
          <FieldError id={`${id}-amount-error`}>{errors.amount}</FieldError>
        </Field>
      </div>
      <RateNameTranslations
        id={id}
        languages={languages}
        placeholder={name || rate.name}
        values={translations}
        onValueChange={(locale, value) =>
          setTranslations((current) => ({ ...current, [locale]: value }))
        }
      />
      {errors.form ? (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <Button
          type="submit"
          size="sm"
          aria-disabled={isPending || undefined}
          className="aria-disabled:opacity-60"
        >
          {isPending ? "Saving…" : "Save"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-disabled={isPending || undefined}
          className="aria-disabled:opacity-60"
          onClick={() => {
            if (!isPending) onClose();
          }}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
