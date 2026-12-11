"use client";

import type { ShippingRateKind } from "@skateshop/db/schema";

import {
  RadioGroup,
  RadioGroupItem,
} from "@skateshop/ui/components/radio-group";

interface RateKindFieldProps {
  defaultValue: ShippingRateKind;
}

export function RateKindField({ defaultValue }: RateKindFieldProps) {
  return (
    <RadioGroup
      name="kind"
      defaultValue={defaultValue}
      aria-label="Rate type"
      className="flex flex-wrap gap-x-5 gap-y-2"
    >
      <label className="flex items-center gap-2 text-sm text-foreground">
        <RadioGroupItem value="delivery" />
        Delivery
      </label>
      <label className="flex items-center gap-2 text-sm text-foreground">
        <RadioGroupItem value="pickup" />
        Local pickup
      </label>
    </RadioGroup>
  );
}
