import type { Metadata } from "next";

import {
  listInventory,
  listInventoryCollections,
} from "@skateshop/db/inventory";
import { Button } from "@skateshop/ui/components/button";
import Link from "next/link";
import { cache, Suspense } from "react";

import { getDb } from "@/lib/db";
import { toInventoryRows } from "@/lib/inventory-grid";
import { requireOwnerStore } from "@/lib/owner-store";

import { PageHeader } from "../page-header";
import { Skeleton } from "../skeleton";
import { InventoryGrid } from "./inventory-grid";

export const metadata: Metadata = { title: "Inventory" };

type InventoryPageProps = PageProps<"/dashboard/[slug]/inventory">;

const getInventory = cache(async (slug: string) => {
  const store = await requireOwnerStore(slug);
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
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 md:gap-6">
      <PageHeader
        title="Inventory"
        description={
          <Suspense fallback={<Skeleton className="inline-block h-3.5 w-56" />}>
            <InventorySummary {...props} />
          </Suspense>
        }
      />
      <Suspense fallback={<Skeleton className="h-140 rounded-xl" />}>
        <InventoryList {...props} />
      </Suspense>
    </main>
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
