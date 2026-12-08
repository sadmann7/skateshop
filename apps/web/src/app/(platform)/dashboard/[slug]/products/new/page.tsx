import type { Metadata } from "next";

import { maxProductImages } from "@skateshop/db/catalog";
import { headers } from "next/headers";
import { Suspense } from "react";

import { getStoreLanguages } from "@/lib/locales";
import { requireOwnerStore } from "@/lib/owner-store";
import { getStoreUrlPreview } from "@/lib/product-handle";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { ProductEditorSkeleton } from "../product-editor-skeleton";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "New product" };

export default function NewProductPage({
  params,
}: PageProps<"/dashboard/[slug]/products/new">) {
  return (
    <main>
      <Suspense fallback={<ProductEditorSkeleton />}>
        <NewProductForm params={params} />
      </Suspense>
    </main>
  );
}

async function NewProductForm({
  params,
}: Pick<PageProps<"/dashboard/[slug]/products/new">, "params">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const host = (await headers()).get("host") ?? "";

  return (
    <ProductForm
      storeSlug={store.slug}
      productId={null}
      languages={getStoreLanguages(store)}
      currency={store.currency}
      maxImages={maxProductImages}
      storeUrlPreview={getStoreUrlPreview(
        getStoreUrl(store.slug, host, getRootDomain()),
        host,
      )}
      initialValues={{
        status: "draft",
        name: "",
        slug: "",
        description: "",
        variants: [
          {
            key: "new-0",
            name: "Default",
            sku: "",
            price: "",
            inventory: "0",
            isOrdered: false,
            names: {},
            optionValues: {},
          },
        ],
        options: [],
        translations: {},
      }}
    />
  );
}
