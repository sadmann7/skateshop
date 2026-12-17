import type { Metadata } from "next";

import { listStoreCustomers } from "@skateshop/db/customers";
import { Button } from "@skateshop/ui/components/button";
import { DataTableSkeleton } from "@skateshop/ui/components/data-table/data-table-skeleton";
import { Main } from "@skateshop/ui/components/main";
import { UsersIcon } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { cache, Suspense } from "react";

import { getDb } from "@/lib/db";
import { toSearchString } from "@/lib/search-params";
import { requireStoreAccess } from "@/lib/store-access";
import { parseTimeZone, timeZoneCookie } from "@/lib/time-zone";

import { denseTableClassName } from "../dense-table";
import { PageHeader } from "../page-header";
import { Skeleton } from "../skeleton";
import { CustomersTable } from "./customers-table";
import {
  customersTableConfig,
  getCustomersListOptions,
} from "./customers-table-config";

export const metadata: Metadata = { title: "Customers" };

type CustomersPageProps = PageProps<"/dashboard/[slug]/customers">;

const getCustomers = cache(async (slug: string, search: string) => {
  const store = await requireStoreAccess(slug, "customers");
  const query = customersTableConfig.parse(new URLSearchParams(search));
  const [db, cookieStore] = await Promise.all([getDb(), cookies()]);
  const timeZone = parseTimeZone(cookieStore.get(timeZoneCookie)?.value);
  const result = await listStoreCustomers(
    db,
    store.id,
    getCustomersListOptions(query, timeZone),
  );
  return { store, result, timeZone };
});

async function loadCustomers({ params, searchParams }: CustomersPageProps) {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  return getCustomers(slug, toSearchString(search));
}

export default function CustomersPage(props: CustomersPageProps) {
  return (
    <Main className="mx-auto flex w-full max-w-5xl flex-col gap-4 md:gap-6">
      <PageHeader
        title="Customers"
        description={
          <Suspense
            fallback={
              <span className="hidden h-4.5 items-center sm:flex">
                <Skeleton className="h-3.5 w-56" />
              </span>
            }
          >
            <CustomersSummary {...props} />
          </Suspense>
        }
      />
      <Suspense
        fallback={
          <DataTableSkeleton
            columnCount={5}
            rowCount={20}
            withSearch
            filterCount={2}
            actionCount={1}
            withSelection={false}
            cellWidths={[
              "18.75rem",
              "8.75rem",
              "5.625rem",
              "7.5rem",
              "9.375rem",
            ]}
            className={denseTableClassName}
          />
        }
      >
        <CustomersList {...props} />
      </Suspense>
    </Main>
  );
}

async function CustomersSummary(props: CustomersPageProps) {
  const { result } = await loadCustomers(props);
  if (result.total === 0) return "Everyone who pays shows up here.";
  return (
    <span className="hidden sm:inline">
      {result.total === 1 ? "1 customer" : `${result.total} customers`}, by the
      email they paid with
    </span>
  );
}

async function CustomersList(props: CustomersPageProps) {
  const { store, result, timeZone } = await loadCustomers(props);

  if (result.total === 0) {
    return (
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div
          aria-hidden="true"
          className="hidden h-10 items-center border-b border-border px-5 text-xs text-muted-foreground sm:grid sm:grid-cols-[2fr_1fr_0.7fr_0.8fr_1fr]"
        >
          <span>Customer</span>
          <span>Country</span>
          <span>Orders</span>
          <span>Spent</span>
          <span className="text-end">Last order</span>
        </div>
        <div className="flex flex-col items-center gap-4 px-6 py-16 text-center sm:px-8 sm:py-18">
          <span
            aria-hidden="true"
            className="flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground"
          >
            <UsersIcon className="size-5" />
          </span>
          <div className="flex flex-col gap-1.5">
            <h2 className="text-lg leading-6 font-semibold text-foreground">
              No customers yet
            </h2>
            <p className="max-w-100 text-sm leading-5 text-muted-foreground">
              Buyers check out as guests. Once someone pays, they show up here
              with every order they place under the same email.
            </p>
          </div>
          <Button
            variant="outline"
            render={<Link href={`/dashboard/${store.slug}/orders`} />}
          >
            View orders
          </Button>
        </div>
      </div>
    );
  }

  return (
    <CustomersTable
      slug={store.slug}
      currency={store.currency}
      result={result}
      timeZone={timeZone}
    />
  );
}
