import type { Metadata } from "next";

import { listShippingRates, maxShippingRates } from "@skateshop/db/shipping";
import { Button } from "@skateshop/ui/components/button";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { requireOwnerStore } from "@/lib/owner-store";

import { PageHeader } from "../page-header";
import { Skeleton } from "../skeleton";
import { removeShippingRateAction } from "./actions";
import { ShippingRateForm } from "./shipping-rate-form";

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
      <div className="flex w-full max-w-180 flex-col gap-6 md:gap-8">
        <Suspense fallback={<Skeleton className="h-48 rounded-xl" />}>
          <ShippingRates params={params} />
        </Suspense>
      </div>
    </main>
  );
}

async function ShippingRates({
  params,
}: Pick<PageProps<"/dashboard/[slug]/shipping">, "params">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const rates = await listShippingRates(await getDb(), store.id);

  return (
    <>
      {rates.length > 0 ? (
        <section aria-labelledby="shipping-rates">
          <h2 id="shipping-rates" className="sr-only">
            Shipping rates
          </h2>
          <ul className="flex flex-col divide-y rounded-xl border bg-card">
            {rates.map((rate) => (
              <li
                key={rate.id}
                className="flex items-center justify-between gap-4 px-4 py-3"
              >
                <span className="flex min-w-0 flex-col">
                  <bdi className="truncate font-medium">{rate.name}</bdi>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {rate.amount === 0
                      ? "Free"
                      : formatPrice(rate.amount, store.currency, "en")}
                  </span>
                </span>
                <form
                  action={removeShippingRateAction.bind(null, slug, rate.id)}
                >
                  <Button type="submit" variant="ghost" size="sm">
                    Remove<span className="sr-only"> {rate.name}</span>
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {rates.length < maxShippingRates ? (
        <ShippingRateForm slug={slug} currency={store.currency} />
      ) : (
        <p className="text-sm text-muted-foreground">
          Stripe Checkout offers up to {maxShippingRates} rates. Remove one to
          add another.
        </p>
      )}
    </>
  );
}
