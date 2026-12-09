import { auth } from "@clerk/nextjs/server";
import { getOwnerStore } from "@skateshop/db/dashboard";
import { exportStoreCustomers } from "@skateshop/db/exports";
import { cookies } from "next/headers";

import { createCsvStream, getCsvResponse, mapBatches } from "@/lib/csv";
import {
  customerExportHeader,
  getCsvFilename,
  getCustomerExportRow,
} from "@/lib/csv-export";
import { getDb } from "@/lib/db";
import { parseTimeZone, timeZoneCookie } from "@/lib/time-zone";

import {
  customersTableConfig,
  getCustomersListOptions,
} from "../customers-table-config";

export async function GET(
  request: Request,
  { params }: RouteContext<"/dashboard/[slug]/customers/export">,
) {
  const { userId } = await auth();
  if (!userId) return new Response(null, { status: 401 });

  const { slug } = await params;
  const db = await getDb();
  const store = await getOwnerStore(db, userId, slug);
  if (!store) return new Response(null, { status: 404 });

  const timeZone = parseTimeZone((await cookies()).get(timeZoneCookie)?.value);
  const options = getCustomersListOptions(
    customersTableConfig.parse(new URL(request.url).searchParams),
    timeZone,
  );

  const batches = mapBatches(
    exportStoreCustomers(db, store.id, options),
    (customer) => [getCustomerExportRow(customer, store.currency, timeZone)],
  );
  return getCsvResponse(
    createCsvStream(customerExportHeader, batches),
    getCsvFilename(store.slug, "customers", new Date(), timeZone, options),
  );
}
