"use client";

import type { StoreAnalytics } from "@skateshop/db/analytics";

import {
  SegmentedControl,
  SegmentedControlItem,
} from "@skateshop/ui/components/segmented-control";
import { useState } from "react";

import { VariantName } from "@/components/variant-name";
import { formatPrice } from "@/lib/format";

import { RankedList } from "./ranked-list";

interface BestSellersProps {
  bestSellers: StoreAnalytics["bestSellers"];
  currency: string;
}

type Level = "products" | "variants";
type Measure = "revenue" | "units";

function formatUnits(units: number) {
  return units === 1 ? "1 unit" : `${units.toLocaleString("en-US")} units`;
}

export function BestSellers({ bestSellers, currency }: BestSellersProps) {
  const [level, setLevel] = useState<Level>("products");
  const [measure, setMeasure] = useState<Measure>("revenue");
  const rows = bestSellers[level][measure];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl
          aria-label="Rank"
          value={level}
          onValueChange={(value) => setLevel(value as Level)}
        >
          <SegmentedControlItem value="products">Products</SegmentedControlItem>
          <SegmentedControlItem value="variants">Variants</SegmentedControlItem>
        </SegmentedControl>
        <SegmentedControl
          aria-label="Rank by"
          value={measure}
          onValueChange={(value) => setMeasure(value as Measure)}
        >
          <SegmentedControlItem value="revenue">Revenue</SegmentedControlItem>
          <SegmentedControlItem value="units">Units</SegmentedControlItem>
        </SegmentedControl>
      </div>
      <RankedList
        emptyText="Nothing sold in this range."
        items={rows.map((row) => ({
          key: row.key,
          label: row.name,
          detail: row.detail ? <VariantName name={row.detail} /> : null,
          value: measure === "revenue" ? row.revenue : row.units,
          valueText:
            measure === "revenue"
              ? formatPrice(row.revenue, currency, "en")
              : formatUnits(row.units),
          note:
            measure === "revenue"
              ? formatUnits(row.units)
              : formatPrice(row.revenue, currency, "en"),
        }))}
      />
    </div>
  );
}
