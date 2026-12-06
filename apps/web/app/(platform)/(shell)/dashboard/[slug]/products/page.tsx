import type { Metadata } from "next";

import { listOwnerProducts } from "@skateshop/db/catalog";
import { Badge } from "@skateshop/ui/components/badge";
import { Button } from "@skateshop/ui/components/button";
import Link from "next/link";

import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { requireOwnerStore } from "@/lib/owner-store";

export const metadata: Metadata = { title: "Products" };

const statusLabels = {
  active: "Active",
  draft: "Draft",
  archived: "Archived",
} as const;

export default async function ProductsPage({
  params,
}: PageProps<"/dashboard/[slug]/products">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const products = await listOwnerProducts(
    getDb(),
    store.id,
    store.defaultLocale,
  );

  function formatRange(min: number | null, max: number | null) {
    if (min === null || max === null) return "No variants";
    const low = formatPrice(min, store.currency, "en");
    return min === max
      ? low
      : `${low} – ${formatPrice(max, store.currency, "en")}`;
  }

  if (products.length === 0) {
    return (
      <main className="flex flex-col items-start gap-4 rounded-lg border border-dashed p-6">
        <div className="flex flex-col gap-1">
          <h2 className="font-medium">No products yet</h2>
          <p className="text-sm text-muted-foreground">
            Add a product with its price and stock. It stays a draft until you
            make it active.
          </p>
        </div>
        <Button render={<Link href={`/dashboard/${slug}/products/new`} />}>
          Add your first product
        </Button>
      </main>
    );
  }

  return (
    <main className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="font-medium">
          {products.length === 1 ? "1 product" : `${products.length} products`}
        </h2>
        <Button render={<Link href={`/dashboard/${slug}/products/new`} />}>
          New product
        </Button>
      </div>
      <ul className="flex flex-col divide-y rounded-lg border">
        {products.map((product) => (
          <li
            key={product.id}
            className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 hover:bg-muted/50"
          >
            <div className="flex min-w-0 flex-col">
              <Link
                href={`/dashboard/${slug}/products/${product.id}`}
                className="truncate font-medium after:absolute after:inset-0"
              >
                {product.name ?? "Untitled product"}
              </Link>
              <span className="text-sm text-muted-foreground">
                {formatRange(product.minPrice, product.maxPrice)} ·{" "}
                {product.inventory} in stock
                {product.variantCount > 1 &&
                  ` · ${product.variantCount} variants`}
              </span>
            </div>
            <Badge
              variant={product.status === "active" ? "secondary" : "outline"}
            >
              {statusLabels[product.status]}
            </Badge>
          </li>
        ))}
      </ul>
    </main>
  );
}
