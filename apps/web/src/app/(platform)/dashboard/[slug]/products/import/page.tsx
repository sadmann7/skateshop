import type { Metadata } from "next";

import { Suspense } from "react";

import { requireOwnerStore } from "@/lib/owner-store";

import { PageHeader } from "../../page-header";
import { Skeleton } from "../../skeleton";
import { ProductImport } from "./product-import";

export const metadata: Metadata = { title: "Import products" };

export const maxDuration = 300;

type ImportPageProps = PageProps<"/dashboard/[slug]/products/import">;

export default function ImportProductsPage({ params }: ImportPageProps) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 md:gap-6">
      <PageHeader
        title="Import products"
        description="Add or update products from a CSV, including Shopify's product export."
      />
      <Suspense fallback={<Skeleton className="h-56 rounded-xl" />}>
        <ImportForm params={params} />
      </Suspense>
    </main>
  );
}

async function ImportForm({ params }: Pick<ImportPageProps, "params">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  return <ProductImport slug={store.slug} />;
}
