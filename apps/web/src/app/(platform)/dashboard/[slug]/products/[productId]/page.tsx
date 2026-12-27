import type { Metadata } from "next";

import { getOwnerProduct, maxProductImages } from "@skateshop/db/catalog";
import {
  getProductCollectionIds,
  listOwnerCollections,
} from "@skateshop/db/collections";
import { listShippingRates } from "@skateshop/db/shipping";
import { canStoreRole } from "@skateshop/db/store-roles";
import { Main } from "@skateshop/ui/components/main";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";

import { getDb } from "@/lib/db";
import { getStoreLanguages } from "@/lib/locales";
import { formatPriceInput } from "@/lib/product-form";
import { getStoreUrlPreview } from "@/lib/product-handle";
import { isProductId } from "@/lib/product-id";
import { requireStoreAccess } from "@/lib/store-access";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { setProductArchivedAction } from "../actions";
import { ProductCollectionsField } from "../product-collections-field";
import { ProductEditorSkeleton } from "../product-editor-skeleton";
import { ProductForm } from "../product-form";
import { ProductImages } from "../product-images";

export const metadata: Metadata = { title: "Edit product" };

type ProductParams =
  PageProps<"/dashboard/[slug]/products/[productId]">["params"];

const getProduct = cache(async (slug: string, productId: string) => {
  const store = await requireStoreAccess(slug, "products");
  if (!isProductId(productId)) notFound();

  const db = await getDb();
  const [product, collections, collectionIds, shippingRates] =
    await Promise.all([
      getOwnerProduct(db, store.id, productId, store.defaultLocale),
      listOwnerCollections(db, store.id, store.defaultLocale),
      getProductCollectionIds(db, store.id, productId),
      listShippingRates(db, store.id),
    ]);
  if (!product) notFound();
  return {
    store,
    product,
    collections,
    collectionIds,
    hasShippingRates: shippingRates.length > 0,
  };
});

type ProductSearchParams =
  PageProps<"/dashboard/[slug]/products/[productId]">["searchParams"];

export default function EditProductPage({
  params,
  searchParams,
}: PageProps<"/dashboard/[slug]/products/[productId]">) {
  return (
    <Main>
      <Suspense fallback={<ProductEditorSkeleton />}>
        <ProductEditor params={params} searchParams={searchParams} />
      </Suspense>
    </Main>
  );
}

async function ProductEditor({
  params,
  searchParams,
}: {
  params: ProductParams;
  searchParams: ProductSearchParams;
}) {
  const { slug, productId } = await params;
  const { language, created } = await searchParams;
  const { store, product, collections, collectionIds, hasShippingRates } =
    await getProduct(slug, productId);
  const host = (await headers()).get("host") ?? "";
  const storeUrl = getStoreUrl(store, host, getRootDomain());

  return (
    <ProductForm
      storeSlug={store.slug}
      storeName={store.name}
      languages={getStoreLanguages(store)}
      initialLanguage={typeof language === "string" ? language : undefined}
      productId={product.id}
      currency={store.currency}
      maxImages={maxProductImages}
      storeUrlPreview={getStoreUrlPreview(storeUrl, host)}
      storeProductUrl={`${storeUrl}/${product.slug}`}
      hasShippingRates={hasShippingRates}
      canAcceptPayments={store.canAcceptPayments}
      canManagePayments={canStoreRole(store.role, "payments")}
      isJustCreated={created === "1"}
      archiveAction={setProductArchivedAction.bind(
        null,
        store.slug,
        product.id,
        true,
      )}
      restoreAction={setProductArchivedAction.bind(
        null,
        store.slug,
        product.id,
        false,
      )}
      collections={
        <ProductCollectionsField
          storeSlug={store.slug}
          productId={product.id}
          collections={collections}
          selectedIds={collectionIds}
        />
      }
      images={
        <ProductImages
          storeSlug={store.slug}
          productId={product.id}
          productName={product.name}
          maxImages={maxProductImages}
          images={product.images}
        />
      }
      initialValues={{
        status: product.status,
        name: product.name,
        slug: product.slug,
        description: product.description ?? "",
        seoTitle: product.seoTitle ?? "",
        seoDescription: product.seoDescription ?? "",
        variants: product.variants.map((variant) => ({
          key: variant.id,
          id: variant.id,
          name: variant.name,
          sku: variant.sku ?? "",
          price: formatPriceInput(variant.price, store.currency),
          inventory: String(variant.inventory),
          loadedInventory: String(variant.inventory),
          isOrdered: variant.isOrdered,
          names: Object.fromEntries(
            variant.translations.map((item) => [item.locale, item.name]),
          ),
          optionValues: Object.fromEntries(
            product.options.flatMap((option) => {
              const value = option.values.find((item) =>
                variant.optionValueIds.includes(item.id),
              );
              return value ? [[option.id, value.id]] : [];
            }),
          ),
        })),
        options: product.options.map((option) => ({
          key: option.id,
          id: option.id,
          name: option.name,
          names: Object.fromEntries(
            option.translations.map((item) => [item.locale, item.name]),
          ),
          values: option.values.map((value) => ({
            key: value.id,
            id: value.id,
            value: value.value,
            names: Object.fromEntries(
              value.translations.map((item) => [item.locale, item.value]),
            ),
          })),
        })),
        translations: Object.fromEntries(
          product.translations.map((item) => [
            item.locale,
            {
              name: item.name,
              slug: item.slug,
              description: item.description ?? "",
              seoTitle: item.seoTitle ?? "",
              seoDescription: item.seoDescription ?? "",
            },
          ]),
        ),
      }}
    />
  );
}
