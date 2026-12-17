import type { Metadata } from "next";

import {
  listInventory,
  listInventoryCollections,
} from "@skateshop/db/inventory";
import { Button } from "@skateshop/ui/components/button";
import { Main } from "@skateshop/ui/components/main";
import Link from "next/link";
import { cache, Suspense } from "react";

import { getDb } from "@/lib/db";
import { toInventoryRows } from "@/lib/inventory-grid";
import { requireStoreAccess } from "@/lib/store-access";

import { PageHeader } from "../page-header";
import { Skeleton } from "../skeleton";
import { InventoryGrid } from "./inventory-grid";

export const metadata: Metadata = { title: "Inventory" };

type InventoryPageProps = PageProps<"/dashboard/[slug]/inventory">;

const getInventory = cache(async (slug: string) => {
  const store = await requireStoreAccess(slug, "inventory");
  const db = await getDb();
  const [items, collections] = await Promise.all([
    listInventory(db, store.id, store.defaultLocale),
    listInventoryCollections(db, store.id, store.defaultLocale),
  ]);
  return { store, items, collections };
});

async function loadInventory({ params }: InventoryPageProps) {
  const { slug } = await params;
  return getInventory(slug);
}

export default function InventoryPage(props: InventoryPageProps) {
  return (
    <Main className="mx-auto flex w-full max-w-5xl flex-col gap-4 md:gap-6">
      <PageHeader
        title="Inventory"
        description={
          <Suspense
            fallback={
              <span className="flex h-4.5 items-center">
                <Skeleton className="h-3.5 w-24" />
              </span>
            }
          >
            <InventorySummary {...props} />
          </Suspense>
        }
      />
      <Suspense fallback={<InventoryGridSkeleton />}>
        <InventoryList {...props} />
      </Suspense>
    </Main>
  );
}

function InventoryGridSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1 py-0.5 sm:block">
        <Skeleton className="h-4 w-full max-w-145" />
        <Skeleton className="h-4 w-56 sm:hidden" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-9 w-21 rounded-lg" />
          <Skeleton className="h-9 w-22 rounded-lg" />
          <Skeleton className="h-9 w-27 rounded-lg" />
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:ms-auto sm:w-auto">
          <div className="flex h-5 basis-full items-center sm:basis-auto">
            <Skeleton className="h-3.5 w-32" />
          </div>
          <Skeleton className="h-9 flex-1 rounded-lg sm:w-20 sm:flex-none" />
          <Skeleton className="h-9 flex-1 rounded-lg sm:w-30 sm:flex-none" />
        </div>
      </div>
      <div
        aria-hidden="true"
        className="box-content flex h-150 flex-col overflow-hidden rounded-xl border border-border bg-card"
      >
        <div className="grid h-9 shrink-0 grid-cols-6 items-center gap-4 border-b border-border bg-muted/40 px-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-3.5 w-16" />
          ))}
        </div>
        <div className="flex flex-1 flex-col divide-y divide-border overflow-hidden">
          {Array.from({ length: 16 }).map((_, rowIndex) => (
            <div
              key={rowIndex}
              className="grid h-9 shrink-0 grid-cols-6 items-center gap-4 px-3"
            >
              {Array.from({ length: 6 }).map((_, colIndex) => (
                <Skeleton key={colIndex} className="h-3.5 w-full" />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

async function InventorySummary(props: InventoryPageProps) {
  const { items } = await loadInventory(props);
  if (items.length === 0) return "Stock and prices for every size and color.";
  return items.length === 1 ? "1 variant" : `${items.length} variants`;
}

async function InventoryList(props: InventoryPageProps) {
  const { store, items, collections } = await loadInventory(props);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-lg leading-6 font-semibold text-foreground">
            Nothing to stock yet
          </h2>
          <p className="max-w-95 text-sm leading-5 text-muted-foreground">
            Add a product with its sizes, and each one shows up here to restock
            and reprice in one place.
          </p>
        </div>
        <Button
          render={<Link href={`/dashboard/${store.slug}/products/new`} />}
        >
          Add product
        </Button>
      </div>
    );
  }

  return (
    <InventoryGrid
      slug={store.slug}
      currency={store.currency}
      initialRows={toInventoryRows(items, store.currency, collections)}
      collections={collections.map(({ id, name }) => ({ id, name }))}
    />
  );
}
