import { auth } from "@clerk/nextjs/server";
import { getOwnerStore } from "@skateshop/db/dashboard";
import { exportStoreProducts } from "@skateshop/db/exports";
import { cookies } from "next/headers";

import { createCsvStream, getCsvResponse, mapBatches } from "@/lib/csv";
import {
  getCsvFilename,
  getProductExportRows,
  productExportHeader,
} from "@/lib/csv-export";
import { getDb } from "@/lib/db";
import { parseTimeZone, timeZoneCookie } from "@/lib/time-zone";

import {
  getProductsListOptions,
  productsTableConfig,
} from "../products-table-config";

export async function GET(
  request: Request,
  { params }: RouteContext<"/dashboard/[slug]/products/export">,
) {
  const { userId } = await auth();
  if (!userId) return new Response(null, { status: 401 });

  const { slug } = await params;
  const db = await getDb();
  const store = await getOwnerStore(db, userId, slug);
  if (!store) return new Response(null, { status: 404 });

  const url = new URL(request.url);
  const timeZone = parseTimeZone((await cookies()).get(timeZoneCookie)?.value);
  const options = getProductsListOptions(
    productsTableConfig.parse(url.searchParams),
    store.defaultLocale,
  );

  const batches = mapBatches(
    exportStoreProducts(db, store.id, options),
    (product) => getProductExportRows(product, store.currency, url.origin),
  );
  return getCsvResponse(
    createCsvStream(productExportHeader, batches),
    getCsvFilename(store.slug, "products", new Date(), timeZone),
  );
}
