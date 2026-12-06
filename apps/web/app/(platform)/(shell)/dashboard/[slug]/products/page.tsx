import type { Metadata } from "next";

import { listOwnerProducts } from "@skateshop/db/catalog";
import { Badge } from "@skateshop/ui/components/badge";
import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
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
      <main className="flex flex-col items-start gap-4 rounded-xl border border-dashed p-8">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">No products yet</h2>
          <p className="text-muted-foreground">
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
        <h2 className="font-semibold">
          {products.length === 1 ? "1 product" : `${products.length} products`}
        </h2>
        <Button render={<Link href={`/dashboard/${slug}/products/new`} />}>
          New product
        </Button>
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/50 text-start text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2.5 text-start font-medium">
                Product
              </th>
              <th scope="col" className="px-4 py-2.5 text-start font-medium">
                Status
              </th>
              <th
                scope="col"
                className="hidden px-4 py-2.5 text-end font-medium sm:table-cell"
              >
                Price
              </th>
              <th scope="col" className="px-4 py-2.5 text-end font-medium">
                Stock
              </th>
              <th
                scope="col"
                className="hidden px-4 py-2.5 text-end font-medium md:table-cell"
              >
                Variants
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {products.map((product) => (
              <tr
                key={product.id}
                className="relative transition-colors hover:bg-muted/50"
              >
                <td className="w-full max-w-0 px-4 py-3.5">
                  <Link
                    href={`/dashboard/${slug}/products/${product.id}`}
                    className="block truncate font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
                  >
                    {product.name ?? "Untitled product"}
                  </Link>
                </td>
                <td className="px-4 py-3.5">
                  <Badge
                    variant={
                      product.status === "active" ? "secondary" : "outline"
                    }
                  >
                    {statusLabels[product.status]}
                  </Badge>
                </td>
                <td className="hidden px-4 py-3.5 text-end whitespace-nowrap tabular-nums sm:table-cell">
                  {formatRange(product.minPrice, product.maxPrice)}
                </td>
                <td
                  className={cn(
                    "px-4 py-3.5 text-end tabular-nums",
                    product.inventory === 0 && "text-destructive",
                  )}
                >
                  {product.inventory}
                </td>
                <td className="hidden px-4 py-3.5 text-end text-muted-foreground tabular-nums md:table-cell">
                  {product.variantCount}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
