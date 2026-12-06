import type { Metadata } from "next";

import { getOwnerProduct, maxProductImages } from "@skateshop/db/catalog";
import { Button } from "@skateshop/ui/components/button";
import { ChevronLeftIcon } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
import { formatPriceInput } from "@/lib/product-form";
import { isProductId } from "@/lib/product-id";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { Skeleton } from "../../skeleton";
import { setProductArchivedAction } from "../actions";
import { ProductForm } from "../product-form";
import { ProductImages } from "../product-images";

export const metadata: Metadata = { title: "Edit product" };

type ProductParams =
  PageProps<"/dashboard/[slug]/products/[productId]">["params"];

const getProduct = cache(async (slug: string, productId: string) => {
  const store = await requireOwnerStore(slug);
  if (!isProductId(productId)) notFound();

  const product = await getOwnerProduct(
    await getDb(),
    store.id,
    productId,
    store.defaultLocale,
  );
  if (!product) notFound();
  return { store, product };
});

export default function EditProductPage({
  params,
  searchParams,
}: PageProps<"/dashboard/[slug]/products/[productId]">) {
  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          href="../products"
          className="inline-flex items-center gap-1 self-start text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronLeftIcon
            aria-hidden="true"
            className="size-4 rtl:rotate-180"
          />
          Products
        </Link>
        <h1 className="text-2xl leading-7.5 font-semibold tracking-tight">
          <Suspense fallback={<Skeleton className="h-7.5 w-56" />}>
            <ProductTitle params={params} />
          </Suspense>
        </h1>
      </div>
      <Suspense fallback={<Skeleton className="h-96 max-w-2xl rounded-xl" />}>
        <ProductEditor params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ProductTitle({ params }: { params: ProductParams }) {
  const { slug, productId } = await params;
  const { product } = await getProduct(slug, productId);
  return product.name || "Untitled product";
}

async function ProductEditor({
  params,
  searchParams,
}: Pick<
  PageProps<"/dashboard/[slug]/products/[productId]">,
  "params" | "searchParams"
>) {
  const { slug, productId } = await params;
  const { images: imagesParam } = await searchParams;
  const { store, product } = await getProduct(slug, productId);
  const host = (await headers()).get("host") ?? "";
  const isArchived = product.status === "archived";

  return (
    <>
      {isArchived && (
        <div className="flex max-w-2xl flex-wrap items-center justify-between gap-4 rounded-xl border border-dashed p-4">
          <p className="text-sm text-muted-foreground">
            This product is archived, so the store doesn't show it.
          </p>
          <form
            action={setProductArchivedAction.bind(
              null,
              store.slug,
              product.id,
              false,
            )}
          >
            <Button type="submit" variant="outline">
              Restore as draft
            </Button>
          </form>
        </div>
      )}
      <ProductForm
        key={product.status}
        storeSlug={store.slug}
        productId={product.id}
        currency={store.currency}
        maxImages={maxProductImages}
        productUrlPrefix={getStoreUrl(store.slug, host, getRootDomain())}
        images={
          <ProductImages
            storeSlug={store.slug}
            productId={product.id}
            productName={product.name}
            maxImages={maxProductImages}
            images={product.images}
            hasFailedUpload={imagesParam === "failed"}
          />
        }
        initialValues={{
          status: product.status,
          name: product.name,
          slug: product.slug,
          description: product.description ?? "",
          variants: product.variants.map((variant) => ({
            key: variant.id,
            id: variant.id,
            name: variant.name,
            sku: variant.sku ?? "",
            price: formatPriceInput(variant.price, store.currency),
            inventory: String(variant.inventory),
            loadedInventory: String(variant.inventory),
            isOrdered: variant.isOrdered,
          })),
        }}
      />
      {!isArchived && (
        <div className="flex max-w-2xl flex-col items-start gap-3 border-t pt-6">
          <div className="flex flex-col gap-1">
            <h2 className="font-medium">Archive product</h2>
            <p className="text-sm text-muted-foreground">
              The store stops showing it. Past orders keep their details, and
              you can restore it later.
            </p>
          </div>
          <form
            action={setProductArchivedAction.bind(
              null,
              store.slug,
              product.id,
              true,
            )}
          >
            <Button type="submit" variant="destructive">
              Archive
            </Button>
          </form>
        </div>
      )}
    </>
  );
}
