"use client";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@skateshop/ui/components/select";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import {
  minProductsForSort,
  parseStoreSort,
  sortStoreProducts,
  type StoreSort,
} from "@/lib/store-sort";

export interface StoreCatalogItem {
  id: string;
  price: number;
  createdAt: number;
  node: React.ReactNode;
}

export interface StoreSortLabels {
  label: string;
  featured: string;
  newest: string;
  priceAsc: string;
  priceDesc: string;
}

interface StoreCatalogProps {
  heading: string;
  headingLevel?: 1 | 2;
  headingLanguage?: { lang?: string; dir?: string };
  description?: React.ReactNode;
  countLabel: string;
  items: StoreCatalogItem[];
  sortLabels: StoreSortLabels;
}

export function StoreCatalog({
  heading,
  headingLevel = 2,
  headingLanguage,
  description,
  countLabel,
  items,
  sortLabels,
}: StoreCatalogProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlSort = parseStoreSort(searchParams.get("sort"));
  const [pending, setPending] = React.useState<{
    from: StoreSort;
    to: StoreSort;
  } | null>(null);

  const Heading = headingLevel === 1 ? "h1" : "h2";
  const sort = pending && pending.from === urlSort ? pending.to : urlSort;
  const showSort = items.length >= minProductsForSort;
  const sortedItems = showSort ? sortStoreProducts(items, sort) : items;

  function onSortChange(value: string | null) {
    const nextSort = parseStoreSort(value);
    if (nextSort === sort) return;

    setPending({ from: urlSort, to: nextSort });
    const params = new URLSearchParams(searchParams.toString());
    if (nextSort === "featured") {
      params.delete("sort");
    } else {
      params.set("sort", nextSort);
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }

  return (
    <div className="flex flex-col gap-5 md:gap-8">
      <div className="flex items-end justify-between gap-2 md:items-center md:gap-4">
        <div className="flex min-w-0 flex-1 flex-col md:flex-row md:items-center md:justify-between md:gap-4">
          <Heading
            id="catalog-heading"
            {...headingLanguage}
            className="text-[22px]/7 font-medium tracking-[-0.03em] text-(--s-foreground) md:flex-1 md:text-[32px]/10 md:font-semibold md:tracking-normal rtl:font-semibold rtl:tracking-normal rtl:md:text-[30px]/11"
          >
            {heading}
          </Heading>
          <span className="text-[13px]/5 text-(--s-soft) tabular-nums md:text-sm/5">
            {countLabel}
          </span>
        </div>

        {showSort ? (
          <Select value={sort} onValueChange={onSortChange}>
            <SelectTrigger
              aria-label={sortLabels.label}
              className="h-8 shrink-0 gap-1 rounded-(--s-radius-button) border-0 bg-(--s-background) py-0 ps-2.5 pe-2 text-[13px]/5 text-(--s-foreground) shadow-[inset_0_0_0_1px_var(--s-control-line)] transition-colors hover:bg-(--s-subtle) focus-visible:ring-2 focus-visible:ring-(--s-ring) dark:bg-(--s-background) dark:hover:bg-(--s-subtle) [&_svg]:size-3 [&_svg]:text-(--s-soft)"
            >
              <span className="text-(--s-soft)">{sortLabels.label}:</span>
              <SelectValue className="flex-none font-medium text-(--s-foreground)" />
            </SelectTrigger>
            <SelectContent
              align="end"
              sideOffset={4}
              alignItemWithTrigger={false}
              className="w-50 min-w-50 rounded-(--s-radius-button) bg-(--s-background) text-(--s-foreground) shadow-(--s-menu-shadow)"
            >
              <SelectGroup>
                <SelectItem
                  value="featured"
                  className="h-8 rounded-(--s-radius-button) px-2.5 pe-8 text-[13px]/5 text-(--s-foreground) focus:bg-(--s-tile) focus:text-(--s-foreground) data-selected:bg-(--s-tile) data-selected:font-medium [&_svg]:size-3"
                >
                  {sortLabels.featured}
                </SelectItem>
                <SelectItem
                  value="newest"
                  className="h-8 rounded-(--s-radius-button) px-2.5 pe-8 text-[13px]/5 text-(--s-foreground) focus:bg-(--s-tile) focus:text-(--s-foreground) data-selected:bg-(--s-tile) data-selected:font-medium [&_svg]:size-3"
                >
                  {sortLabels.newest}
                </SelectItem>
                <SelectItem
                  value="price-asc"
                  className="h-8 rounded-(--s-radius-button) px-2.5 pe-8 text-[13px]/5 text-(--s-foreground) focus:bg-(--s-tile) focus:text-(--s-foreground) data-selected:bg-(--s-tile) data-selected:font-medium [&_svg]:size-3"
                >
                  {sortLabels.priceAsc}
                </SelectItem>
                <SelectItem
                  value="price-desc"
                  className="h-8 rounded-(--s-radius-button) px-2.5 pe-8 text-[13px]/5 text-(--s-foreground) focus:bg-(--s-tile) focus:text-(--s-foreground) data-selected:bg-(--s-tile) data-selected:font-medium [&_svg]:size-3"
                >
                  {sortLabels.priceDesc}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        ) : null}
      </div>

      {description}

      <ul className="grid grid-cols-2 gap-x-3 gap-y-7 md:grid-cols-3 md:gap-x-6 md:gap-y-10 lg:grid-cols-4">
        {sortedItems.map((item) => (
          <React.Fragment key={item.id}>{item.node}</React.Fragment>
        ))}
      </ul>
    </div>
  );
}

export function StoreCatalogFallback({
  heading,
  headingLevel = 2,
  headingLanguage,
  description,
  countLabel,
  items,
  sortLabels,
}: StoreCatalogProps) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  const showSort = items.length >= minProductsForSort;

  return (
    <div className="flex flex-col gap-5 md:gap-8">
      <div className="flex items-end justify-between gap-2 md:items-center md:gap-4">
        <div className="flex min-w-0 flex-1 flex-col md:flex-row md:items-center md:justify-between md:gap-4">
          <Heading
            id="catalog-heading"
            {...headingLanguage}
            className="text-[22px]/7 font-medium tracking-[-0.03em] text-(--s-foreground) md:flex-1 md:text-[32px]/10 md:font-semibold md:tracking-normal rtl:font-semibold rtl:tracking-normal rtl:md:text-[30px]/11"
          >
            {heading}
          </Heading>
          <span className="text-[13px]/5 text-(--s-soft) tabular-nums md:text-sm/5">
            {countLabel}
          </span>
        </div>

        {showSort ? (
          <div
            aria-hidden="true"
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-(--s-radius-button) bg-(--s-background) ps-2.5 pe-2 text-[13px]/5 shadow-[inset_0_0_0_1px_var(--s-control-line)]"
          >
            <span className="text-(--s-soft)">{sortLabels.label}:</span>
            <span className="font-medium text-(--s-foreground)">
              {sortLabels.featured}
            </span>
          </div>
        ) : null}
      </div>

      {description}

      <ul className="grid grid-cols-2 gap-x-3 gap-y-7 md:grid-cols-3 md:gap-x-6 md:gap-y-10 lg:grid-cols-4">
        {items.map((item) => (
          <React.Fragment key={item.id}>{item.node}</React.Fragment>
        ))}
      </ul>
    </div>
  );
}
