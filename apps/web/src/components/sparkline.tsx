"use client";

import {
  type ChartConfig,
  ChartContainer,
  useChartDirection,
} from "@skateshop/ui/components/chart";
import { cn } from "@skateshop/ui/lib/utils";
import { Line, LineChart, XAxis, YAxis } from "recharts";

interface SparklineProps {
  values: number[];
  className?: string;
}

const chartConfig = {
  value: { label: "Trend", color: "var(--cobalt)" },
} satisfies ChartConfig;

export function Sparkline({ values, className }: SparklineProps) {
  const data = values.map((value, index) => ({ index, value }));

  return (
    <ChartContainer
      config={chartConfig}
      aria-hidden="true"
      className={cn("pointer-events-none aspect-auto h-8 w-full", className)}
      initialDimension={{ width: 120, height: 32 }}
    >
      <SparklinePlot data={data} />
    </ChartContainer>
  );
}

function SparklinePlot({ data }: { data: { index: number; value: number }[] }) {
  const isRtl = useChartDirection() === "rtl";

  return (
    <LineChart
      data={data}
      margin={{ top: 2, right: 2, bottom: 2, left: 2 }}
      accessibilityLayer={false}
    >
      <XAxis dataKey="index" hide reversed={isRtl} />
      <YAxis hide domain={[0, "dataMax"]} />
      <Line
        dataKey="value"
        type="monotone"
        stroke="var(--color-value)"
        strokeWidth={1.5}
        dot={false}
        isAnimationActive={false}
      />
    </LineChart>
  );
}
