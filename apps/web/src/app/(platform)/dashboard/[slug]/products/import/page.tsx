import type { Metadata } from "next";

import { Main } from "@skateshop/ui/components/main";
import { Suspense } from "react";

import { requireStoreAccess } from "@/lib/store-access";

import { PageHeader } from "../../page-header";
import { Skeleton } from "../../skeleton";
import { ProductImport } from "./product-import";

export const metadata: Metadata = { title: "Import products" };

export const maxDuration = 300;

type ImportPageProps = PageProps<"/dashboard/[slug]/products/import">;

export default function ImportProductsPage({ params }: ImportPageProps) {
  return (
    <Main className="mx-auto flex w-full max-w-3xl flex-col gap-4 md:gap-6">
      <PageHeader
        title="Import products"
        description="Add or update products from a CSV, including Shopify's product export."
      />
      <Suspense
        fallback={
          <div aria-busy="true" className="flex flex-col gap-3">
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-12">
              <Skeleton className="size-6 rounded-sm" />
              <div className="flex h-5 items-center">
                <Skeleton className="h-3.5 w-36" />
              </div>
              <Skeleton className="h-9 w-28 rounded-lg" />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-col">
                <div className="flex h-5 items-center">
                  <Skeleton className="h-3.5 w-full" />
                </div>
                <div className="flex h-5 items-center">
                  <Skeleton className="h-3.5 w-full" />
                </div>
                <div className="flex h-5 items-center">
                  <Skeleton className="h-3.5 w-3/4" />
                </div>
                <div className="flex h-5 items-center sm:hidden">
                  <Skeleton className="h-3.5 w-full" />
                </div>
                <div className="flex h-5 items-center sm:hidden">
                  <Skeleton className="h-3.5 w-2/3" />
                </div>
              </div>
              <div className="flex flex-col">
                <div className="flex h-5 items-center">
                  <Skeleton className="h-3.5 w-full" />
                </div>
                <div className="flex h-5 items-center">
                  <Skeleton className="h-3.5 w-2/3" />
                </div>
                <div className="flex h-5 items-center sm:hidden">
                  <Skeleton className="h-3.5 w-1/2" />
                </div>
              </div>
            </div>
          </div>
        }
      >
        <ImportForm params={params} />
      </Suspense>
    </Main>
  );
}

async function ImportForm({ params }: Pick<ImportPageProps, "params">) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "products");
  return <ProductImport slug={store.slug} />;
}
