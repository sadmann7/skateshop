import { auth } from "@clerk/nextjs/server";
import { getOwnerStore } from "@skateshop/db/dashboard";
import { exportStoreOrders } from "@skateshop/db/exports";
import { cookies } from "next/headers";

import { createCsvStream, getCsvResponse, mapBatches } from "@/lib/csv";
import {
  getCsvFilename,
  getOrderExportHeader,
  getOrderExportRows,
} from "@/lib/csv-export";
import { getDb } from "@/lib/db";
import { parseTimeZone, timeZoneCookie } from "@/lib/time-zone";

import {
  getOrdersListOptions,
  ordersTableConfig,
} from "../orders-table-config";

export async function GET(
  request: Request,
  { params }: RouteContext<"/dashboard/[slug]/orders/export">,
) {
  const { userId } = await auth();
  if (!userId) return new Response(null, { status: 401 });

  const { slug } = await params;
  const db = await getDb();
  const store = await getOwnerStore(db, userId, slug);
  if (!store) return new Response(null, { status: 404 });

  const searchParams = new URL(request.url).searchParams;
  const rows = searchParams.get("rows") === "items" ? "items" : "orders";
  const timeZone = parseTimeZone((await cookies()).get(timeZoneCookie)?.value);
  const options = getOrdersListOptions(
    ordersTableConfig.parse(searchParams),
    timeZone,
  );

  const batches = mapBatches(
    exportStoreOrders(db, store.id, options),
    (order) => getOrderExportRows(order, rows, timeZone),
  );
  return getCsvResponse(
    createCsvStream(getOrderExportHeader(rows), batches),
    getCsvFilename(
      store.slug,
      rows === "items" ? "order-items" : "orders",
      new Date(),
      timeZone,
      options,
    ),
  );
}
