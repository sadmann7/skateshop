"use client";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@skateshop/ui/components/select";
import { Skeleton } from "@skateshop/ui/components/skeleton";
import { ChevronDownIcon } from "lucide-react";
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
  headingId?: string;
  headingLevel?: 1 | 2;
  headingLanguage?: { lang?: string; dir?: string };
  description?: React.ReactNode;
  countLabel: string;
  items: StoreCatalogItem[];
  sortLabels: StoreSortLabels;
}

const catalogContainerClassName = "flex flex-col gap-5 md:gap-8";
const catalogHeaderClassName =
  "flex items-end justify-between gap-2 md:items-center md:gap-4";
const catalogTitleGroupClassName =
  "flex min-w-0 flex-1 flex-col md:flex-row md:items-center md:justify-between md:gap-4";
const catalogHeadingClassName =
  "s-heading text-[22px]/7 text-(--s-foreground) md:flex-1 md:text-[32px]/10 rtl:md:text-[30px]/11";
const catalogCountClassName =
  "text-[13px]/5 text-(--s-soft) tabular-nums md:text-sm/5";
const catalogGridClassName =
  "grid grid-cols-2 gap-x-3 gap-y-7 md:grid-cols-3 md:gap-x-6 md:gap-y-10 lg:grid-cols-4";
const sortTriggerBaseClassName =
  "h-9 shrink-0 gap-1 rounded-(--s-radius-button) bg-(--s-background) py-0 ps-2.5 pe-2 text-[13px]/5 text-(--s-foreground) shadow-[inset_0_0_0_1px_var(--s-control-line)]";

export function StoreCatalog({
  heading,
  headingId = "catalog-heading",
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
    <div className={catalogContainerClassName}>
      <div className={catalogHeaderClassName}>
        <div className={catalogTitleGroupClassName}>
          <Heading
            id={headingId}
            {...headingLanguage}
            className={catalogHeadingClassName}
          >
            {heading}
          </Heading>
          <span className={catalogCountClassName}>{countLabel}</span>
        </div>

        {showSort ? (
          <Select value={sort} onValueChange={onSortChange}>
            <SelectTrigger
              aria-label={sortLabels.label}
              className={`${sortTriggerBaseClassName} border-0 transition-colors hover:bg-(--s-subtle) focus-visible:ring-2 focus-visible:ring-(--s-ring) dark:bg-(--s-background) dark:hover:bg-(--s-subtle) [&_svg]:size-3 [&_svg]:text-(--s-soft)`}
            >
              <span className="text-(--s-soft)">{sortLabels.label}:</span>
              <SelectValue className="flex-none font-medium text-(--s-foreground)" />
            </SelectTrigger>
            <SelectContent
              align="end"
              sideOffset={4}
              alignItemWithTrigger={false}
              className="w-50 min-w-50 rounded-(--s-radius-menu) bg-(--s-background) text-(--s-foreground) shadow-(--s-menu-shadow)"
            >
              <SelectGroup>
                <SelectItem
                  value="featured"
                  className="h-8 rounded-(--s-radius-badge) px-2.5 pe-8 text-[13px]/5 text-(--s-foreground) focus:bg-(--s-tile) focus:text-(--s-foreground) data-selected:bg-(--s-tile) data-selected:font-medium [&_svg]:size-3"
                >
                  {sortLabels.featured}
                </SelectItem>
                <SelectItem
                  value="newest"
                  className="h-8 rounded-(--s-radius-badge) px-2.5 pe-8 text-[13px]/5 text-(--s-foreground) focus:bg-(--s-tile) focus:text-(--s-foreground) data-selected:bg-(--s-tile) data-selected:font-medium [&_svg]:size-3"
                >
                  {sortLabels.newest}
                </SelectItem>
                <SelectItem
                  value="price-asc"
                  className="h-8 rounded-(--s-radius-badge) px-2.5 pe-8 text-[13px]/5 text-(--s-foreground) focus:bg-(--s-tile) focus:text-(--s-foreground) data-selected:bg-(--s-tile) data-selected:font-medium [&_svg]:size-3"
                >
                  {sortLabels.priceAsc}
                </SelectItem>
                <SelectItem
                  value="price-desc"
                  className="h-8 rounded-(--s-radius-badge) px-2.5 pe-8 text-[13px]/5 text-(--s-foreground) focus:bg-(--s-tile) focus:text-(--s-foreground) data-selected:bg-(--s-tile) data-selected:font-medium [&_svg]:size-3"
                >
                  {sortLabels.priceDesc}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        ) : null}
      </div>

      {description}

      <ul className={catalogGridClassName}>
        {sortedItems.map((item) => (
          <React.Fragment key={item.id}>{item.node}</React.Fragment>
        ))}
      </ul>
    </div>
  );
}

export function StoreCatalogFallback({
  heading,
  headingId = "catalog-heading",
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
    <div className={catalogContainerClassName}>
      <div className={catalogHeaderClassName}>
        <div className={catalogTitleGroupClassName}>
          <Heading
            id={headingId}
            {...headingLanguage}
            className={catalogHeadingClassName}
          >
            {heading}
          </Heading>
          <span className={catalogCountClassName}>{countLabel}</span>
        </div>

        {showSort ? (
          <div
            aria-hidden="true"
            className={`inline-flex items-center justify-between whitespace-nowrap ${sortTriggerBaseClassName}`}
          >
            <span className="text-(--s-soft)">{sortLabels.label}:</span>
            <span className="font-medium text-(--s-foreground)">
              {sortLabels.featured}
            </span>
            <ChevronDownIcon className="pointer-events-none size-3 shrink-0 text-(--s-soft)" />
          </div>
        ) : null}
      </div>

      {description}

      <ul className={catalogGridClassName}>
        {items.map((item) => (
          <React.Fragment key={item.id}>{item.node}</React.Fragment>
        ))}
      </ul>
    </div>
  );
}

export function StoreCatalogSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div aria-busy="true" className={catalogContainerClassName}>
      <div aria-hidden="true" className={catalogHeaderClassName}>
        <div className={catalogTitleGroupClassName}>
          <Skeleton className="h-7 w-48 rounded-(--s-radius-badge) md:h-10 md:w-64 rtl:md:h-11" />
          <Skeleton className="h-5 w-16 rounded-(--s-radius-badge)" />
        </div>
      </div>

      <ul aria-hidden="true" className={catalogGridClassName}>
        {Array.from({ length: count }, (_, index) => (
          <li key={index} className="flex h-full flex-col gap-2.5 md:gap-3">
            <Skeleton className="aspect-4/5 w-full rounded-(--s-radius-tile)" />
            <div className="flex flex-col gap-0.5 md:flex-row md:items-baseline md:justify-between md:gap-3">
              <Skeleton className="h-5 w-3/4 rounded-(--s-radius-badge) md:h-6 md:w-1/2" />
              <Skeleton className="h-5 w-16 rounded-(--s-radius-badge) md:h-6" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
