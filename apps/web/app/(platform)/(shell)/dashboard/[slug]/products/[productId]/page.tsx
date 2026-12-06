import type { Metadata } from "next";

import { getOwnerProduct, maxProductImages } from "@skateshop/db/catalog";
import { Button } from "@skateshop/ui/components/button";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
import { formatPriceInput } from "@/lib/product-form";
import { isProductId } from "@/lib/product-id";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { setProductArchivedAction } from "../actions";
import { ProductForm } from "../product-form";
import { ProductImages } from "../product-images";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage({
  params,
}: PageProps<"/dashboard/[slug]/products/[productId]">) {
  const { slug, productId } = await params;
  const store = await requireOwnerStore(slug);
  if (!isProductId(productId)) notFound();

  const product = await getOwnerProduct(
    getDb(),
    store.id,
    productId,
    store.defaultLocale,
  );
  if (!product) notFound();

  const host = (await headers()).get("host") ?? "";
  const isArchived = product.status === "archived";

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link
          href={`/dashboard/${slug}/products`}
          className="text-sm text-muted-foreground"
        >
          Products
        </Link>
        <h2 className="text-lg font-semibold">
          {product.name || "Untitled product"}
        </h2>
      </div>
      {isArchived && (
        <div className="flex max-w-2xl flex-wrap items-center justify-between gap-4 rounded-lg border border-dashed p-4">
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
        productUrlPrefix={getStoreUrl(store.slug, host, getRootDomain())}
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
            <h3 className="font-medium">Archive product</h3>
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
    </main>
  );
}
