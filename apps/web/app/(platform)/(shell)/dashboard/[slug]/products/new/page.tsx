import type { Metadata } from "next";

import { headers } from "next/headers";
import Link from "next/link";

import { requireOwnerStore } from "@/lib/owner-store";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "New product" };

export default async function NewProductPage({
  params,
}: PageProps<"/dashboard/[slug]/products/new">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const host = (await headers()).get("host") ?? "";

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link
          href={`/dashboard/${slug}/products`}
          className="text-sm text-muted-foreground"
        >
          Products
        </Link>
        <h2 className="text-lg font-semibold">New product</h2>
      </div>
      <ProductForm
        storeSlug={store.slug}
        productId={null}
        currency={store.currency}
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
    </main>
  );
}
