import type { Metadata } from "next";

import { maxProductImages } from "@skateshop/db/catalog";
import { listOwnerCollections } from "@skateshop/db/collections";
import { listShippingRates } from "@skateshop/db/shipping";
import { Main } from "@skateshop/ui/components/main";
import { headers } from "next/headers";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { getStoreLanguages } from "@/lib/locales";
import { getStoreUrlPreview } from "@/lib/product-handle";
import { requireStoreAccess } from "@/lib/store-access";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { ProductCollectionsField } from "../product-collections-field";
import { ProductEditorSkeleton } from "../product-editor-skeleton";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "New product" };

export default function NewProductPage({
  params,
}: PageProps<"/dashboard/[slug]/products/new">) {
  return (
    <Main>
      <Suspense fallback={<ProductEditorSkeleton />}>
        <NewProductForm params={params} />
      </Suspense>
    </Main>
  );
}

async function NewProductForm({
  params,
}: Pick<PageProps<"/dashboard/[slug]/products/new">, "params">) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "products");
  const db = await getDb();
  const [host, collections, shippingRates] = await Promise.all([
    headers().then((list) => list.get("host") ?? ""),
    listOwnerCollections(db, store.id, store.defaultLocale),
    listShippingRates(db, store.id),
  ]);

  return (
    <ProductForm
      storeSlug={store.slug}
      storeName={store.name}
      productId={null}
      languages={getStoreLanguages(store)}
      currency={store.currency}
      maxImages={maxProductImages}
      hasShippingRates={shippingRates.length > 0}
      collections={
        <ProductCollectionsField
          storeSlug={store.slug}
          productId={null}
          collections={collections}
          selectedIds={[]}
        />
      }
      storeUrlPreview={getStoreUrlPreview(
        getStoreUrl(store, host, getRootDomain()),
        host,
      )}
      initialValues={{
        status: "draft",
        name: "",
        slug: "",
        description: "",
        seoTitle: "",
        seoDescription: "",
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
