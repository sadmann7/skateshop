"use client";

import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  useChartDirection,
} from "@skateshop/ui/components/chart";
import { cn } from "@skateshop/ui/lib/utils";
import { useId } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from "recharts";

import { formatPrice } from "@/lib/format";
import { formatBucketLabel, formatBucketTick } from "@/lib/sales-range";

export interface TrendPoint {
  key: string;
  previousKey: string | null;
  value: number;
  previousValue: number;
}

interface TrendChartProps {
  label: string;
  data: TrendPoint[];
  format: "money" | "count" | "percent";
  variant?: "area" | "bar";
  currency: string;
  className?: string;
}

const chartConfig = {
  value: { label: "This period", color: "var(--cobalt)" },
  previousValue: { label: "Previous period", color: "var(--muted-foreground)" },
} satisfies ChartConfig;

const percentFormatter = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 1,
});

function formatValue(
  value: number,
  format: "money" | "count" | "percent",
  currency: string,
) {
  if (format === "percent") return percentFormatter.format(value);
  return format === "money"
    ? formatPrice(value, currency, "en")
    : value.toLocaleString("en-US");
}

function formatAxisValue(
  value: number,
  format: "money" | "count" | "percent",
  currency: string,
) {
  if (format === "percent") return percentFormatter.format(value);
  if (format === "count") {
    return new Intl.NumberFormat("en-US", { notation: "compact" }).format(
      value,
    );
  }
  const money = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  });
  const { maximumFractionDigits = 2 } = money.resolvedOptions();
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value / 10 ** maximumFractionDigits);
}

export function TrendChart({
  label,
  data,
  format,
  variant = "area",
  currency,
  className,
}: TrendChartProps) {
  return (
    <figure className={cn("flex flex-col gap-3", className)}>
      <ChartContainer
        config={chartConfig}
        className="aspect-auto h-48 w-full sm:h-56"
        aria-hidden="true"
      >
        <TrendChartPlot
          data={data}
          format={format}
          variant={variant}
          currency={currency}
        />
      </ChartContainer>
      <div className="sr-only">
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">This period</th>
              <th scope="col">Previous period</th>
            </tr>
          </thead>
          <tbody>
            {data.map((point) => (
              <tr key={point.key}>
                <th scope="row">{formatBucketLabel(point.key)}</th>
                <td>{formatValue(point.value, format, currency)}</td>
                <td>
                  {point.previousKey === null
                    ? "None"
                    : `${formatBucketLabel(point.previousKey)}: ${formatValue(point.previousValue, format, currency)}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

function TrendChartPlot({
  data,
  format,
  variant,
  currency,
}: Omit<TrendChartProps, "label" | "className">) {
  const direction = useChartDirection();
  const isRtl = direction === "rtl";
  const fillId = `trend-fill-${useId().replace(/:/g, "")}`;

  return (
    <ComposedChart
      data={data.map((point) =>
        point.previousKey === null ? { ...point, previousValue: null } : point,
      )}
      margin={{ top: 8, right: 4, bottom: 0, left: 4 }}
      accessibilityLayer={false}
    >
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--color-value)" stopOpacity={0.14} />
          <stop offset="100%" stopColor="var(--color-value)" stopOpacity={0} />
        </linearGradient>
      </defs>
      <CartesianGrid vertical={false} stroke="var(--border)" />
      <XAxis
        dataKey="key"
        reversed={isRtl}
        tickLine={false}
        axisLine={false}
        tickMargin={8}
        minTickGap={24}
        interval="preserveStartEnd"
        tickFormatter={formatBucketTick}
      />
      <YAxis
        orientation={isRtl ? "right" : "left"}
        width="auto"
        tickLine={false}
        axisLine={false}
        tickMargin={4}
        tickCount={4}
        allowDecimals={format === "percent"}
        tickFormatter={(value: number) =>
          formatAxisValue(value, format, currency)
        }
      />
      <ChartTooltip
        cursor={
          variant === "bar"
            ? { fill: "var(--muted)" }
            : { stroke: "var(--border)", strokeWidth: 1 }
        }
        reverseDirection={{ x: isRtl }}
        isAnimationActive={false}
        content={({ active, payload }) => {
          const point = payload?.[0]?.payload as TrendPoint | undefined;
          if (!active || !point) return null;
          return (
            <div className="grid min-w-44 gap-2 rounded-lg bg-popover px-3 py-2 text-xs leading-4 text-popover-foreground shadow-edge-popover">
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-0.5 w-2.5 rounded-full bg-(--color-value)"
                  />
                  {formatBucketLabel(point.key)}
                </span>
                <span className="font-mono font-medium tabular-nums">
                  {formatValue(point.value, format, currency)}
                </span>
              </div>
              {point.previousKey === null ? null : (
                <div className="flex items-center justify-between gap-4 text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="w-2.5 border-t border-dashed border-(--color-previousValue)"
                    />
                    {formatBucketLabel(point.previousKey)}
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatValue(point.previousValue, format, currency)}
                  </span>
                </div>
              )}
            </div>
          );
        }}
      />
      <Line
        dataKey="previousValue"
        type="linear"
        stroke="var(--color-previousValue)"
        strokeOpacity={0.5}
        strokeWidth={1.5}
        strokeDasharray="3 3"
        dot={false}
        activeDot={false}
        isAnimationActive={false}
      />
      {variant === "bar" ? (
        <Bar
          dataKey="value"
          fill="var(--color-value)"
          radius={[2, 2, 0, 0]}
          maxBarSize={24}
          isAnimationActive={false}
        />
      ) : (
        <Area
          dataKey="value"
          type="linear"
          stroke="var(--color-value)"
          strokeWidth={2}
          strokeLinejoin="round"
          fill={`url(#${fillId})`}
          dot={false}
          activeDot={{ r: 3.5, strokeWidth: 2, stroke: "var(--background)" }}
          isAnimationActive={false}
        />
      )}
    </ComposedChart>
  );
}
