import { auth } from "@clerk/nextjs/server";
import { getOwnerProduct } from "@skateshop/db/catalog";
import { getOwnerStore } from "@skateshop/db/dashboard";
import {
  findProductImportMatches,
  getImportedHandles,
} from "@skateshop/db/product-import";
import { createHash } from "node:crypto";

import { getDb } from "@/lib/db";
import {
  decodeImportFile,
  type ExistingProduct,
  type ImportPreview,
  maxImportBytes,
  planProductImport,
  readProductImport,
} from "@/lib/product-import";

function preview(body: ImportPreview, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(
  request: Request,
  { params }: RouteContext<"/dashboard/[slug]/products/import/preview">,
) {
  const { userId } = await auth();
  if (!userId) return preview({ error: "Sign in again to import." }, 401);

  const { slug } = await params;
  const db = await getDb();
  const store = await getOwnerStore(db, userId, slug);
  if (!store) {
    return preview({ error: "This store changed. Reload the page." }, 404);
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File)) {
    return preview({ error: "Choose a CSV file." }, 400);
  }
  if (file.size === 0) {
    return preview({ error: "This file is empty." }, 400);
  }
  if (file.size > maxImportBytes) {
    return preview(
      { error: "Keep the file to 4 MB. Split it into smaller files." },
      413,
    );
  }

  const decoded = decodeImportFile(new Uint8Array(await file.arrayBuffer()));
  if ("error" in decoded) return preview({ error: decoded.error }, 400);
  const { products, errors, notices, ignoredColumns, skippedProducts } =
    readProductImport(decoded.text, store.currency);
  if (products.length === 0) {
    return preview(
      {
        error:
          errors.map((issue) => issue.message).join(" ") ||
          "This file has no products. Add a row under the headings.",
      },
      400,
    );
  }
  const matches = await findProductImportMatches(
    db,
    store.id,
    products.map((product) => product.handle),
    products.flatMap((product) =>
      product.variants.flatMap((variant) => (variant.sku ? [variant.sku] : [])),
    ),
  );

  const existingById = new Map<string, ExistingProduct>();
  const productIds = [
    ...new Set([...matches.bySlug.values(), ...matches.bySku.values()]),
  ];
  for (let start = 0; start < productIds.length; start += 10) {
    const loaded = await Promise.all(
      productIds
        .slice(start, start + 10)
        .map((productId) =>
          getOwnerProduct(db, store.id, productId, store.defaultLocale),
        ),
    );
    for (const existing of loaded) {
      if (existing) existingById.set(existing.id, existing);
    }
  }

  const fileHash = createHash("sha256").update(decoded.text).digest("hex");
  const imported = await getImportedHandles(db, store.id, fileHash);
  return preview({
    fileErrors: errors,
    notices: [...decoded.notices, ...notices],
    ignoredColumns,
    skippedProducts,
    fileHash,
    plans: planProductImport(
      products,
      matches,
      existingById,
      store.defaultLocale,
    ).map((plan) => ({
      ...plan,
      importedAt: imported.get(plan.handle)?.toISOString() ?? null,
    })),
  });
}
