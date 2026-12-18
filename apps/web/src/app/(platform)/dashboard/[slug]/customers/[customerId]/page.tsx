import type { Metadata } from "next";

import { getStoreCustomer } from "@skateshop/db/customers";
import { Main } from "@skateshop/ui/components/main";
import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { formatCityLine, formatOrderNumber, isOrderId } from "@/lib/orders";
import { requireStoreAccess } from "@/lib/store-access";

import { OrderDate } from "../../orders/order-date";
import { OrderStatusPill } from "../../orders/order-status-pill";
import { Skeleton } from "../../skeleton";

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

function getCountryName(code: string) {
  return countryNames.of(code.toUpperCase()) ?? code;
}

export const metadata: Metadata = { title: "Customer" };

type CustomerPageProps = PageProps<"/dashboard/[slug]/customers/[customerId]">;

export default function CustomerDetailPage({ params }: CustomerPageProps) {
  return (
    <Suspense
      fallback={
        <Main
          aria-busy="true"
          className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8"
        >
          <div className="flex flex-col gap-3">
            <nav
              aria-label="Breadcrumb"
              className="flex h-8 items-center gap-1.5 text-[0.8125rem] leading-4 text-muted-foreground"
            >
              <Link
                href="../customers"
                className="rounded-sm transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                Customers
              </Link>
              <span aria-hidden="true">/</span>
            </nav>
            <div className="flex flex-col items-start gap-1">
              <Skeleton className="h-7 w-40" />
              <Skeleton className="h-4.5 w-56" />
            </div>
          </div>
          <div
            aria-hidden="true"
            className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-0"
          >
            <div className="flex min-w-0 flex-col gap-8 lg:pe-10">
              <div className="flex flex-col">
                <div className="flex h-7.5 items-center">
                  <Skeleton className="h-3.5 w-14" />
                </div>
                <ul className="flex flex-col">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <li
                      key={index}
                      className="flex min-h-11 items-center gap-3 border-t border-border py-2 sm:min-h-9"
                    >
                      <Skeleton className="h-4 w-24 shrink-0" />
                      <Skeleton className="h-5.5 w-18 shrink-0 rounded-full" />
                      <Skeleton className="hidden h-4 flex-1 sm:block" />
                      <Skeleton className="ms-auto h-4 w-16 shrink-0" />
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-col">
                <div className="flex h-7.5 items-center">
                  <Skeleton className="h-3.5 w-20" />
                </div>
                <div className="grid gap-x-6 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5 border-t border-border py-3">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-4 w-44" />
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3.5 w-24" />
                  </div>
                </div>
              </div>
            </div>
            <aside className="border-t border-border pt-6 lg:border-s lg:border-t-0 lg:ps-6 lg:pt-0">
              <dl className="flex flex-col gap-5">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="flex flex-col gap-1.5">
                    <dt className="flex h-4 items-center">
                      <Skeleton className="h-3 w-20" />
                    </dt>
                    <dd className="flex flex-col gap-1">
                      <Skeleton className="h-4.5 w-36" />
                      {index === 1 ? <Skeleton className="h-4 w-28" /> : null}
                    </dd>
                  </div>
                ))}
              </dl>
            </aside>
          </div>
        </Main>
      }
    >
      <CustomerDetail params={params} />
    </Suspense>
  );
}

async function CustomerDetail({ params }: Pick<CustomerPageProps, "params">) {
  const { slug, customerId } = await params;
  const store = await requireStoreAccess(slug, "customers");
  if (!isOrderId(customerId)) notFound();

  const customer = await getStoreCustomer(await getDb(), store.id, customerId);
  if (!customer) notFound();
  if (customer.id !== customerId) {
    redirect(`/dashboard/${store.slug}/customers/${customer.id}`);
  }

  const now = new Date();
  const money = (amount: number) => formatPrice(amount, store.currency, "en");
  const sectionHeading =
    "flex h-7.5 items-center text-[0.8125rem] font-medium text-foreground";
  const orderCount =
    customer.orderCount === 1 ? "1 order" : `${customer.orderCount} orders`;

  return (
    <Main className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8">
      <div className="flex flex-col gap-3">
        <nav
          aria-label="Breadcrumb"
          className="flex h-8 min-w-0 items-center gap-1.5 text-[0.8125rem] leading-4 text-muted-foreground"
        >
          <Link
            href={`/dashboard/${store.slug}/customers`}
            className="rounded-sm transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            Customers
          </Link>
          <span aria-hidden="true">/</span>
        </nav>
        <div className="flex min-w-0 flex-col items-start gap-1">
          <h1 className="max-w-full truncate text-xl leading-7 font-medium tracking-[-0.02em] text-foreground">
            <bdi>{customer.name ?? customer.email}</bdi>
          </h1>
          <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
            {orderCount} · {money(customer.totalSpent)} spent
          </p>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-0">
        <div className="flex min-w-0 flex-col gap-8 lg:pe-10">
          <section aria-labelledby="customer-orders-heading">
            <h2 id="customer-orders-heading" className={sectionHeading}>
              Orders
            </h2>
            <ul className="flex flex-col">
              {customer.orders.map((order) => (
                <li
                  key={order.id}
                  className="relative flex min-h-11 items-center gap-3 border-t border-border py-2 transition-colors hover:bg-muted/50 sm:min-h-9"
                >
                  <Link
                    href={`/dashboard/${store.slug}/orders/${order.id}`}
                    className="w-24 shrink-0 font-mono text-[0.8125rem] leading-4 font-medium text-foreground after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
                  >
                    {formatOrderNumber(order.id)}
                  </Link>
                  <OrderStatusPill status={order.status} />
                  <span className="min-w-0 flex-1 truncate text-[0.8125rem] leading-4 text-muted-foreground max-sm:hidden">
                    <OrderDate
                      date={order.paidAt ?? order.createdAt}
                      now={now}
                    />
                  </span>
                  {order.refundedAmount > 0 && order.status !== "refunded" ? (
                    <span className="ms-auto font-mono text-xs leading-4 whitespace-nowrap text-muted-foreground tabular-nums max-sm:hidden">
                      −{formatPrice(order.refundedAmount, order.currency, "en")}{" "}
                      refunded
                    </span>
                  ) : null}
                  <span className="ms-auto text-end font-mono text-[0.8125rem] leading-4 whitespace-nowrap text-foreground tabular-nums">
                    {formatPrice(order.total, order.currency, "en")}
                  </span>
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-muted-foreground rtl:rotate-180"
                  />
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="customer-addresses-heading">
            <h2 id="customer-addresses-heading" className={sectionHeading}>
              Addresses
            </h2>
            {customer.addresses.length === 0 ? (
              <p className="border-t border-border py-2 text-[0.8125rem] leading-4.5 text-muted-foreground">
                No shipping address recorded.
              </p>
            ) : (
              <ul className="grid gap-x-6 sm:grid-cols-2">
                {customer.addresses.map(({ key, address, orderCount }) => (
                  <li
                    key={key}
                    className="flex flex-col gap-1 border-t border-border py-3 text-[0.8125rem] leading-4.5"
                  >
                    <address className="text-foreground not-italic">
                      <bdi className="font-medium">{address.name}</bdi>
                      <br />
                      {address.line1}
                      {address.line2 ? (
                        <>
                          <br />
                          {address.line2}
                        </>
                      ) : null}
                      <br />
                      {formatCityLine(address)}
                      <br />
                      {getCountryName(address.country)}
                    </address>
                    <span className="text-xs leading-4 text-muted-foreground">
                      {orderCount === 1
                        ? "Used on 1 order"
                        : `Used on ${orderCount} orders`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside
          aria-label="Customer details"
          className="border-t border-border pt-6 lg:sticky lg:top-7 lg:-me-1 lg:max-h-[calc(100svh-3.5rem)] lg:self-start lg:overflow-y-auto lg:border-s lg:border-t-0 lg:ps-6 lg:pe-1 lg:pt-0"
        >
          <dl className="flex flex-col gap-5 text-[0.8125rem] leading-4.5">
            <div className="flex flex-col gap-1.5">
              <dt className="text-xs leading-4 text-muted-foreground">Email</dt>
              <dd className="break-all text-foreground">{customer.email}</dd>
            </div>
            <div className="flex flex-col gap-1.5">
              <dt className="text-xs leading-4 text-muted-foreground">
                Total spent
              </dt>
              <dd className="flex flex-col gap-0.5">
                <span className="font-mono font-medium text-foreground tabular-nums">
                  {money(customer.totalSpent)}
                </span>
                <span className="text-muted-foreground">
                  {orderCount}
                  {` · ${money(Math.round(customer.totalSpent / customer.orderCount))} average`}
                </span>
                {customer.totalRefunded > 0 ? (
                  <span className="text-muted-foreground">
                    {money(customer.totalRefunded)} refunded
                  </span>
                ) : null}
              </dd>
            </div>
            <div className="flex flex-col gap-1.5">
              <dt className="text-xs leading-4 text-muted-foreground">
                Last order
              </dt>
              <dd className="font-medium text-foreground">
                {customer.lastOrderAt ? (
                  <OrderDate date={customer.lastOrderAt} now={now} withTime />
                ) : null}
              </dd>
            </div>
            <div className="flex flex-col gap-1.5">
              <dt className="text-xs leading-4 text-muted-foreground">
                Customer since
              </dt>
              <dd className="text-foreground">
                {customer.firstOrderAt ? (
                  <OrderDate date={customer.firstOrderAt} now={now} />
                ) : null}
              </dd>
            </div>
            {customer.country ? (
              <div className="flex flex-col gap-1.5">
                <dt className="text-xs leading-4 text-muted-foreground">
                  Country
                </dt>
                <dd className="text-foreground">
                  {getCountryName(customer.country)}
                </dd>
              </div>
            ) : null}
            <div className="flex flex-col gap-1.5">
              <dt className="text-xs leading-4 text-muted-foreground">
                Language
              </dt>
              <dd className="text-foreground">
                {languageNames.of(customer.locale) ?? customer.locale}
              </dd>
            </div>
          </dl>
        </aside>
      </div>
    </Main>
  );
}
