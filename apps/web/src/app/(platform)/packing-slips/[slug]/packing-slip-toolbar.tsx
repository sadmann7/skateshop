"use client";

import { Button } from "@skateshop/ui/components/button";
import { Switch } from "@skateshop/ui/components/switch";
import { ArrowLeftIcon, PrinterIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useOptimistic, useTransition } from "react";

import { hidePricesCookie } from "./packing-slips";

interface PackingSlipToolbarProps {
  slug: string;
  count: number;
  showPrices: boolean;
  backHref: string;
}

export function PackingSlipToolbar({
  slug,
  count,
  showPrices,
  backHref,
}: PackingSlipToolbarProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [isShowingPrices, setIsShowingPrices] = useOptimistic(showPrices);
  const id = useId();

  return (
    <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur print:hidden">
      <div className="mx-auto flex h-14 max-w-208 items-center gap-3 px-4">
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Back to orders"
          render={<Link href={backHref} />}
        >
          <ArrowLeftIcon aria-hidden="true" className="rtl:rotate-180" />
        </Button>
        <h1 className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
          {count === 1 ? "Packing slip" : `${count} packing slips`}
        </h1>
        <div className="flex items-center gap-2">
          <Switch
            id={`${id}-prices`}
            size="sm"
            checked={isShowingPrices}
            onCheckedChange={(checked) => {
              document.cookie = `${hidePricesCookie}=${checked ? "0" : "1"}; path=/packing-slips/${slug}; max-age=31536000; samesite=lax`;
              startTransition(() => {
                setIsShowingPrices(checked);
                router.refresh();
              });
            }}
          />
          <label
            htmlFor={`${id}-prices`}
            className="text-[0.8125rem] text-muted-foreground"
          >
            Prices
          </label>
        </div>
        <Button size="sm" onClick={() => window.print()}>
          <PrinterIcon aria-hidden="true" />
          Print
        </Button>
      </div>
    </header>
  );
}
