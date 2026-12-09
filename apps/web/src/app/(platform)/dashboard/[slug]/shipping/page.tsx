import type { Metadata } from "next";

import { listShippingRates, maxShippingRates } from "@skateshop/db/shipping";
import { TruckIcon } from "lucide-react";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { requireOwnerStore } from "@/lib/owner-store";

import { PageHeader } from "../page-header";
import { Skeleton } from "../skeleton";
import { ShippingRateForm } from "./shipping-rate-form";
import { ShippingRateRow } from "./shipping-rate-row";

export const metadata: Metadata = { title: "Shipping" };

export default function ShippingPage({
  params,
}: PageProps<"/dashboard/[slug]/shipping">) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8">
      <PageHeader
        title="Shipping"
        description="Buyers pick one of these rates at checkout, and pay it with their order. Without a rate, shipping is free."
      />
      <Suspense fallback={<Skeleton className="h-48 rounded-xl" />}>
        <ShippingRates params={params} />
      </Suspense>
    </main>
  );
}

async function ShippingRates({
  params,
}: Pick<PageProps<"/dashboard/[slug]/shipping">, "params">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const rates = await listShippingRates(await getDb(), store.id);

  const cheapest = rates[0];
  const formatRate = (amount: number) =>
    amount === 0 ? "Free" : formatPrice(amount, store.currency, "en");

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-0">
      <div className="flex min-w-0 flex-col gap-6 lg:pe-10">
        <section aria-labelledby="shipping-rates">
          <h2 id="shipping-rates" className="sr-only">
            Shipping rates
          </h2>
          {rates.length > 0 ? (
            <ul className="flex flex-col divide-y rounded-xl border bg-card">
              {rates.map((rate) => (
                <ShippingRateRow
                  key={rate.id}
                  slug={slug}
                  currency={store.currency}
                  rate={rate}
                  price={formatRate(rate.amount)}
                />
              ))}
            </ul>
          ) : (
            <div className="flex items-start gap-3 rounded-xl border border-dashed p-5">
              <span
                aria-hidden="true"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
              >
                <TruckIcon className="size-4" />
              </span>
              <div className="flex flex-col gap-0.5">
                <p className="text-sm leading-4.5 font-medium text-foreground">
                  Shipping is free for now
                </p>
                <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
                  Add a rate below to charge for shipping at checkout.
                </p>
              </div>
            </div>
          )}
        </section>
        {rates.length < maxShippingRates ? (
          <ShippingRateForm slug={slug} currency={store.currency} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Stripe Checkout offers up to {maxShippingRates} rates. Remove one to
            add another.
          </p>
        )}
      </div>
      <aside
        aria-label="Checkout"
        className="border-t border-border pt-6 lg:sticky lg:top-7 lg:self-start lg:border-s lg:border-t-0 lg:ps-6 lg:pt-0"
      >
        <dl className="flex flex-col gap-5 text-[0.8125rem] leading-4.5">
          <div className="flex flex-col gap-1.5">
            <dt className="text-xs leading-4 text-muted-foreground">
              At checkout
            </dt>
            <dd className="flex flex-col gap-1">
              <span className="font-medium text-foreground">
                {cheapest
                  ? `${rates.length} ${rates.length === 1 ? "rate" : "rates"}`
                  : "Free shipping"}
              </span>
              {cheapest ? (
                <span className="text-muted-foreground">
                  Cheapest: {formatRate(cheapest.amount)}
                </span>
              ) : null}
            </dd>
          </div>
          <div className="flex flex-col gap-1.5">
            <dt className="text-xs leading-4 text-muted-foreground">
              Currency
            </dt>
            <dd className="font-medium text-foreground">
              {store.currency.toUpperCase()}
            </dd>
          </div>
          <div className="flex flex-col gap-1.5">
            <dt className="text-xs leading-4 text-muted-foreground">Limit</dt>
            <dd className="text-muted-foreground">
              Stripe Checkout offers up to {maxShippingRates} rates, cheapest
              first.
            </dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}
