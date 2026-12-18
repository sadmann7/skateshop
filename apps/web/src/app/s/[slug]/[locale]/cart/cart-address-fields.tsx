"use client";

import { cn } from "@skateshop/ui/lib/utils";
import * as React from "react";

import { maxAddressFieldLength } from "@/lib/gift-card-tax";

export interface CartAddressStep {
  rates: { id: string; label: string }[];
  initial: Partial<Record<FieldName, string>>;
  needsPostalCode: boolean;
  labels: Record<
    | "heading"
    | "note"
    | "name"
    | "line1"
    | "line2"
    | "city"
    | "state"
    | "postalCode"
    | "rate",
    string
  >;
}

const fields = [
  { name: "name", autoComplete: "shipping name", isRequired: true },
  { name: "line1", autoComplete: "shipping address-line1", isRequired: true },
  { name: "line2", autoComplete: "shipping address-line2", isRequired: false },
  { name: "city", autoComplete: "shipping address-level2", isRequired: true },
  { name: "state", autoComplete: "shipping address-level1", isRequired: false },
  {
    name: "postalCode",
    autoComplete: "shipping postal-code",
    isRequired: true,
  },
] as const;

type FieldName = (typeof fields)[number]["name"];

interface CartAddressFieldsProps {
  step: CartAddressStep;
  isSheet: boolean;
  error: object | null;
}

export function CartAddressFields({
  step,
  isSheet,
  error,
}: CartAddressFieldsProps) {
  const isInvalid = error !== null;
  const id = React.useId();
  const [values, setValues] = React.useState<Record<FieldName, string>>({
    name: "",
    line1: "",
    line2: "",
    city: "",
    state: "",
    postalCode: "",
    ...step.initial,
  });
  const [rateId, setRateId] = React.useState(step.rates[0]?.id ?? "");
  const groupRef = React.useRef<HTMLFieldSetElement>(null);
  React.useEffect(() => {
    if (!error) return;
    groupRef.current
      ?.querySelector<HTMLInputElement>('[aria-invalid="true"]')
      ?.focus();
  }, [error]);

  const labelClassName = cn(
    "text-[13px]/5 font-medium text-(--s-foreground)",
    !isSheet && "lg:text-sm/5",
  );

  return (
    <fieldset
      ref={groupRef}
      aria-describedby={`${id}-note`}
      className="flex min-w-0 flex-col gap-3 border-t border-(--s-line) pt-3"
    >
      <legend
        className={cn(
          "float-left mb-1 w-full p-0 text-sm/5 font-semibold text-(--s-foreground)",
          !isSheet && "lg:text-[15px]/6",
        )}
      >
        {step.labels.heading}
      </legend>
      <p id={`${id}-note`} className="-mt-1 text-xs/4 text-(--s-soft)">
        {step.labels.note}
      </p>
      {fields.map((field) => {
        const isRequired =
          field.name === "postalCode" ? step.needsPostalCode : field.isRequired;
        const isFieldInvalid =
          isInvalid && isRequired && !values[field.name].trim();
        return (
          <div key={field.name} className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-${field.name}`} className={labelClassName}>
              {step.labels[field.name]}
            </label>
            <input
              id={`${id}-${field.name}`}
              name={field.name}
              type="text"
              autoComplete={field.autoComplete}
              required={isRequired}
              maxLength={maxAddressFieldLength}
              value={values[field.name]}
              aria-invalid={isFieldInvalid ? true : undefined}
              onChange={(event) => {
                const { value } = event.target;
                setValues((current) => ({ ...current, [field.name]: value }));
              }}
              className={cn(
                "h-11 w-full rounded-(--s-radius-button) border-0 bg-(--s-background) px-3 text-base/6 text-(--s-foreground) transition-shadow outline-none placeholder:text-(--s-soft) focus-visible:ring-2 focus-visible:ring-(--s-ring) rtl:text-right",
                !isSheet && "lg:h-10 lg:text-[15px]/6",
                isFieldInvalid
                  ? "shadow-[inset_0_0_0_1px_var(--s-error)]"
                  : "shadow-[inset_0_0_0_1px_var(--s-control-line)] focus-visible:shadow-[inset_0_0_0_1px_var(--s-foreground)]",
              )}
            />
          </div>
        );
      })}
      {step.rates.length > 1 ? (
        <fieldset className="min-w-0">
          <legend className={cn(labelClassName, "mb-1.5 p-0")}>
            {step.labels.rate}
          </legend>
          <div className="flex flex-col gap-2">
            {step.rates.map((rate) => (
              <label
                key={rate.id}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 text-[13px]/5 text-(--s-body)",
                  !isSheet && "lg:text-sm/5",
                )}
              >
                <input
                  type="radio"
                  name="shippingRateId"
                  value={rate.id}
                  checked={rateId === rate.id}
                  onChange={() => setRateId(rate.id)}
                  className="size-4 accent-(--s-action)"
                />
                <span>{rate.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : rateId ? (
        <input type="hidden" name="shippingRateId" value={rateId} />
      ) : null}
    </fieldset>
  );
}
