"use client";

import type { OrderStatus } from "@skateshop/db/orders";

import { Tabs, TabsList, TabsTab } from "@skateshop/ui/components/tabs";
import { SearchIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import type { OrderStatusFilter } from "@/lib/orders";

interface OrdersToolbarProps {
  slug: string;
  status: OrderStatusFilter;
  query: string;
  counts: Record<"all" | OrderStatus, number>;
}

function buildOrdersHref(
  slug: string,
  status: OrderStatusFilter,
  query: string,
) {
  const params = new URLSearchParams();
  if (status !== "all") params.set("status", status);
  if (query.trim()) params.set("q", query.trim());
  const search = params.toString();
  return `/dashboard/${slug}/orders${search ? `?${search}` : ""}`;
}

export function OrdersToolbar({
  slug,
  status,
  query,
  counts,
}: OrdersToolbarProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const input = inputRef.current;
    if (input && document.activeElement !== input) {
      input.value = query;
    }
  }, [query]);

  const tabs: { value: OrderStatusFilter; label: string; count: number }[] = [
    { value: "all", label: "All", count: counts.all },
    { value: "paid", label: "Paid", count: counts.paid },
    { value: "pending", label: "Pending", count: counts.pending },
    { value: "canceled", label: "Canceled", count: counts.canceled },
  ];
  if (counts.fulfilled > 0 || status === "fulfilled") {
    tabs.push({
      value: "fulfilled",
      label: "Fulfilled",
      count: counts.fulfilled,
    });
  }
  if (counts.refunded > 0 || status === "refunded") {
    tabs.push({ value: "refunded", label: "Refunded", count: counts.refunded });
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = inputRef.current?.value ?? "";
    router.push(buildOrdersHref(slug, status, value));
  }

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <Tabs
        value={status}
        activation="manual"
        className="w-full min-w-0 lg:w-auto"
      >
        <TabsList
          aria-label="Filter orders by status"
          className="w-full lg:w-auto"
        >
          {tabs.map((tab) => (
            <TabsTab
              key={tab.value}
              value={tab.value}
              render={<Link href={buildOrdersHref(slug, tab.value, query)} />}
              className="h-7 flex-1 lg:h-[26px] lg:flex-initial"
            >
              <span>{tab.label}</span>
              <span className="hidden font-mono text-xs text-muted-foreground tabular-nums sm:inline">
                {tab.count}
              </span>
            </TabsTab>
          ))}
        </TabsList>
      </Tabs>

      <form
        role="search"
        onSubmit={onSubmit}
        className="relative flex w-full shrink-0 items-center lg:w-[260px]"
      >
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute start-2.5 size-3.5 text-muted-foreground"
        />
        <input
          ref={inputRef}
          type="search"
          name="q"
          defaultValue={query}
          onChange={(event) => {
            if (event.target.value === "" && query !== "") {
              router.push(buildOrdersHref(slug, status, ""));
            }
          }}
          aria-label="Search orders by number or email"
          placeholder="Search by number or email"
          className="h-8 w-full rounded-lg border border-border bg-transparent ps-8 pe-2.5 text-[0.8125rem] leading-4 text-foreground transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </form>
    </div>
  );
}
