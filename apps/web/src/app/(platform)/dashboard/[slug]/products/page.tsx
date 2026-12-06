import type { Metadata } from "next";

import { listOwnerProducts } from "@skateshop/db/catalog";
import { Button } from "@skateshop/ui/components/button";
import { PlusIcon } from "lucide-react";
import Link from "next/link";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";

import { PageHeader } from "../page-header";
import { ProductsTable } from "./products-table";
import {
  getProductsListOptions,
  productsTableConfig,
} from "./products-table-config";

export const metadata: Metadata = { title: "Products" };

export default async function ProductsPage({
  params,
  searchParams,
}: PageProps<"/dashboard/[slug]/products">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const query = productsTableConfig.parse(await searchParams);
  const result = await listOwnerProducts(
    getDb(),
    store.id,
    getProductsListOptions(query, store.defaultLocale),
  );
  const productCount = Object.values(result.statusCounts).reduce(
    (total, count) => total + count,
    0,
  );

  if (productCount === 0) {
    return (
      <main className="flex flex-col gap-6 md:gap-8">
        <PageHeader
          title="Products"
          description={`Everything ${store.name} sells, with its sizes, stock and photos.`}
        />
        <div className="flex flex-col items-center gap-5 rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center sm:px-8 sm:py-18">
          <div aria-hidden="true" className="flex items-center gap-2">
            <span className="flex h-17.5 w-14 items-center justify-center rounded-[10px] bg-muted">
              <span className="h-11 w-2 rounded-full bg-foreground" />
            </span>
            <span className="flex h-17.5 w-14 items-center justify-center rounded-[10px] bg-muted">
              <span className="h-4.5 w-7.5 rounded-md bg-coping" />
            </span>
            <span className="flex h-17.5 w-14 items-center justify-center rounded-[10px] border-[1.5px] border-dashed border-border text-muted-foreground">
              <PlusIcon className="size-5" />
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            <h2 className="text-lg leading-6 font-semibold text-foreground">
              Add your first product
            </h2>
            <p className="max-w-95 text-sm leading-5 text-muted-foreground">
              Give it a name, a price and its sizes. Photos are optional, and
              you can save it as a draft until it's ready.
            </p>
          </div>
          <Button render={<Link href={`/dashboard/${slug}/products/new`} />}>
            Add product
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex flex-col gap-6 md:gap-8">
      <PageHeader
        title="Products"
        description={
          productCount === 1 ? "1 product" : `${productCount} products`
        }
        actions={
          <Button
            size="sm"
            render={<Link href={`/dashboard/${slug}/products/new`} />}
          >
            Add product
          </Button>
        }
      />
      <ProductsTable slug={slug} currency={store.currency} result={result} />
    </main>
  );
}
