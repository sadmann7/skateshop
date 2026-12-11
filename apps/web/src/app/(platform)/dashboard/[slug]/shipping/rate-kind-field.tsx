"use client";

import type { ShippingRateKind } from "@skateshop/db/schema";

import {
  RadioGroup,
  RadioGroupItem,
} from "@skateshop/ui/components/radio-group";

interface RateKindFieldProps {
  value: ShippingRateKind;
  onValueChange: (value: ShippingRateKind) => void;
}

export function RateKindField({ value, onValueChange }: RateKindFieldProps) {
  return (
    <RadioGroup
      name="kind"
      value={value}
      onValueChange={(next) =>
        onValueChange(next === "pickup" ? "pickup" : "delivery")
      }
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
