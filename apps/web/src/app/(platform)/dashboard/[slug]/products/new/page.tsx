import type { Metadata } from "next";

import { maxProductImages } from "@skateshop/db/catalog";
import { ChevronLeftIcon } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";

import { requireOwnerStore } from "@/lib/owner-store";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { Skeleton } from "../../skeleton";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "New product" };

export default function NewProductPage({
  params,
}: PageProps<"/dashboard/[slug]/products/new">) {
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
          New product
        </h1>
      </div>
      <Suspense fallback={<Skeleton className="h-96 max-w-2xl rounded-xl" />}>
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
      currency={store.currency}
      maxImages={maxProductImages}
      productUrlPrefix={getStoreUrl(store.slug, host, getRootDomain())}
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
          },
        ],
      }}
    />
  );
}
