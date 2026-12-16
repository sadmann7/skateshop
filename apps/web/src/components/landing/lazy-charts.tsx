"use client";

import { cn } from "@skateshop/ui/lib/utils";
import dynamic from "next/dynamic";
import * as React from "react";

import type { TrendPoint } from "@/app/(platform)/dashboard/[slug]/trend-chart";

const TrendChart = dynamic(
  () =>
    import("@/app/(platform)/dashboard/[slug]/trend-chart").then(
      (module) => module.TrendChart,
    ),
  { ssr: false, loading: () => <div className="h-48 sm:h-56" /> },
);

const Sparkline = dynamic(
  () => import("@/components/sparkline").then((module) => module.Sparkline),
  { ssr: false, loading: () => <div className="h-8" /> },
);

function useNearScreen<T extends Element>() {
  const ref = React.useRef<T>(null);
  const [isNear, setIsNear] = React.useState(false);

  React.useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(element);
    // Safari has no requestIdleCallback.
    const hasIdle = "requestIdleCallback" in window;
    const idle = hasIdle
      ? requestIdleCallback(() => setIsNear(true), { timeout: 4000 })
      : window.setTimeout(() => setIsNear(true), 2000);
    return () => {
      observer.disconnect();
      if (hasIdle) cancelIdleCallback(idle);
      else clearTimeout(idle);
    };
  }, []);

  return [ref, isNear] as const;
}

export function LazySparkline({ values }: { values: number[] }) {
  const [ref, isNear] = useNearScreen<HTMLDivElement>();
  return (
    <div ref={ref} className="h-8">
      {isNear ? <Sparkline values={values} /> : null}
    </div>
  );
}

interface LazyTrendChartProps {
  label: string;
  data: TrendPoint[];
  format: "money" | "count";
  variant?: "area" | "bar";
  currency: string;
  className?: string;
}

export function LazyTrendChart({ className, ...props }: LazyTrendChartProps) {
  const [ref, isNear] = useNearScreen<HTMLDivElement>();
  return (
    <div ref={ref} className={cn("min-h-48 sm:min-h-56", className)}>
      {isNear ? <TrendChart {...props} /> : null}
    </div>
  );
}
