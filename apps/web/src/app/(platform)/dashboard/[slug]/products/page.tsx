import type { Metadata } from "next";

import { listOwnerProducts } from "@skateshop/db/catalog";
import { Button } from "@skateshop/ui/components/button";
import { DataTableSkeleton } from "@skateshop/ui/components/data-table/data-table-skeleton";
import { Main } from "@skateshop/ui/components/main";
import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { cache, Suspense } from "react";

import { getDb } from "@/lib/db";
import { toSearchString } from "@/lib/search-params";
import { requireStoreAccess } from "@/lib/store-access";

import { denseTableClassName } from "../dense-table";
import { PageHeader } from "../page-header";
import { Skeleton } from "../skeleton";
import { ProductsTable } from "./products-table";
import {
  getProductsListOptions,
  productsTableConfig,
} from "./products-table-config";

export const metadata: Metadata = { title: "Products" };

type ProductsPageProps = PageProps<"/dashboard/[slug]/products">;

const getProducts = cache(async (slug: string, search: string) => {
  const store = await requireStoreAccess(slug, "products");
  const query = productsTableConfig.parse(new URLSearchParams(search));
  const result = await listOwnerProducts(
    await getDb(),
    store.id,
    getProductsListOptions(query, store.defaultLocale),
  );
  const productCount = Object.values(result.statusCounts).reduce(
    (total, count) => total + count,
    0,
  );
  return { store, result, productCount };
});

async function loadProducts({ params, searchParams }: ProductsPageProps) {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  return getProducts(slug, toSearchString(search));
}

export default function ProductsPage(props: ProductsPageProps) {
  return (
    <Main className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8">
      <PageHeader
        title="Products"
        description={
          <Suspense
            fallback={
              <span className="flex h-4.5 items-center">
                <Skeleton className="h-3.5 w-24" />
              </span>
            }
          >
            <ProductsSummary {...props} />
          </Suspense>
        }
        actions={
          <Suspense
            fallback={
              <>
                <Skeleton className="h-8 w-17 rounded-md" />
                <Skeleton className="h-8 w-26 rounded-md" />
              </>
            }
          >
            <AddProductAction {...props} />
          </Suspense>
        }
      />
      <Suspense
        fallback={
          <DataTableSkeleton
            columnCount={5}
            rowCount={10}
            withSearch
            filterCount={1}
            actionCount={1}
            withSelection={false}
            cellWidths={["17.5rem", "7.5rem", "10rem", "6.25rem", "10rem"]}
            className={denseTableClassName}
          />
        }
      >
        <ProductsList {...props} />
      </Suspense>
    </Main>
  );
}

async function ProductsSummary(props: ProductsPageProps) {
  const { store, productCount } = await loadProducts(props);
  if (productCount === 0) {
    return `Everything ${store.name} sells, with its sizes, stock and photos.`;
  }
  return productCount === 1 ? "1 product" : `${productCount} products`;
}

async function AddProductAction(props: ProductsPageProps) {
  const { store, productCount } = await loadProducts(props);
  if (productCount === 0) return null;

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        render={<Link href={`/dashboard/${store.slug}/products/import`} />}
      >
        Import
      </Button>
      <Button
        size="sm"
        render={<Link href={`/dashboard/${store.slug}/products/new`} />}
      >
        Add product
      </Button>
    </>
  );
}

async function ProductsList(props: ProductsPageProps) {
  const { store, result, productCount } = await loadProducts(props);

  if (productCount === 0) {
    return (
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
            Give it a name, a price and its sizes. Photos are optional, and you
            can save it as a draft until it's ready.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            render={<Link href={`/dashboard/${store.slug}/products/new`} />}
          >
            Add product
          </Button>
          <Button
            variant="outline"
            render={<Link href={`/dashboard/${store.slug}/products/import`} />}
          >
            Import from CSV
          </Button>
        </div>
      </div>
    );
  }

  return (
    <ProductsTable
      slug={store.slug}
      currency={store.currency}
      result={result}
    />
  );
}
