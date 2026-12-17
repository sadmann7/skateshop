import type { Metadata } from "next";

import {
  listShippingRates,
  listShippingRateTranslations,
  maxShippingRates,
} from "@skateshop/db/shipping";
import { Main } from "@skateshop/ui/components/main";
import { TruckIcon } from "lucide-react";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getStoreLanguages } from "@/lib/locales";
import { formatCountries, getShippingCountries } from "@/lib/shipping";
import { requireStoreAccess } from "@/lib/store-access";

import { PageHeader } from "../page-header";
import { Skeleton } from "../skeleton";
import { ShippingRateForm } from "./shipping-rate-form";
import { ShippingRateRow } from "./shipping-rate-row";

export const metadata: Metadata = { title: "Shipping" };

export default function ShippingPage({
  params,
}: PageProps<"/dashboard/[slug]/shipping">) {
  return (
    <Main className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8">
      <PageHeader
        title="Shipping"
        description="Buyers pick one of these rates at checkout, and pay it with their order. Without a rate, shipping is free."
      />
      <Suspense
        fallback={
          <div
            aria-busy="true"
            className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-0"
          >
            <div className="flex min-w-0 flex-col gap-6 lg:pe-10">
              <div className="flex flex-col divide-y rounded-xl border bg-card">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div
                    key={index}
                    className="flex h-11 items-center justify-between gap-4 px-4"
                  >
                    <Skeleton className="h-4 w-36" />
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-4 w-14" />
                      <Skeleton className="h-7 w-12 rounded-md" />
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-4 rounded-xl border bg-card p-5">
                <Skeleton className="h-4.5 w-24" />
                <div className="flex h-5 items-center gap-5">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-4 w-26" />
                </div>
                <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
                  <div className="flex flex-col gap-2">
                    <div className="flex h-5 items-center">
                      <Skeleton className="h-4 w-14" />
                    </div>
                    <Skeleton className="h-9 w-full rounded-lg" />
                  </div>
                  <div className="flex flex-col gap-2">
                    <div className="flex h-5 items-center">
                      <Skeleton className="h-4 w-16" />
                    </div>
                    <Skeleton className="h-9 w-full rounded-lg" />
                  </div>
                </div>
                <Skeleton className="h-9 w-22 rounded-lg" />
              </div>
            </div>
            <aside
              aria-hidden="true"
              className="border-t border-border pt-6 lg:border-s lg:border-t-0 lg:ps-6 lg:pt-0"
            >
              <dl className="flex flex-col gap-5">
                <div className="flex flex-col gap-1.5">
                  <dt className="flex h-4 items-center">
                    <Skeleton className="h-3 w-20" />
                  </dt>
                  <dd className="flex flex-col gap-1">
                    <Skeleton className="h-4.5 w-18" />
                    <Skeleton className="h-4.5 w-28" />
                  </dd>
                </div>
                <div className="flex flex-col gap-1.5">
                  <dt className="flex h-4 items-center">
                    <Skeleton className="h-3 w-14" />
                  </dt>
                  <dd>
                    <Skeleton className="h-4.5 w-24" />
                  </dd>
                </div>
                <div className="flex flex-col gap-1.5">
                  <dt className="flex h-4 items-center">
                    <Skeleton className="h-3 w-16" />
                  </dt>
                  <dd>
                    <Skeleton className="h-4.5 w-10" />
                  </dd>
                </div>
                <div className="flex flex-col gap-1.5">
                  <dt className="flex h-4 items-center">
                    <Skeleton className="h-3 w-12" />
                  </dt>
                  <dd className="flex flex-col">
                    <div className="flex h-4.5 items-center">
                      <Skeleton className="h-3.5 w-full" />
                    </div>
                    <div className="flex h-4.5 items-center">
                      <Skeleton className="h-3.5 w-32" />
                    </div>
                  </dd>
                </div>
              </dl>
            </aside>
          </div>
        }
      >
        <ShippingRates params={params} />
      </Suspense>
    </Main>
  );
}

async function ShippingRates({
  params,
}: Pick<PageProps<"/dashboard/[slug]/shipping">, "params">) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "shipping");
  const db = await getDb();
  const [rates, translationRows] = await Promise.all([
    listShippingRates(db, store.id),
    listShippingRateTranslations(db, store.id),
  ]);
  const languages = getStoreLanguages(store).slice(1);
  const getTranslations = (rateId: string) =>
    Object.fromEntries(
      translationRows
        .filter((row) => row.rateId === rateId)
        .map((row) => [row.locale, row.name]),
    );

  const cheapestDelivery = rates.find((rate) => rate.kind === "delivery");
  const countries = getShippingCountries(store.country, rates);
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
                  languages={languages}
                  rate={{ ...rate, translations: getTranslations(rate.id) }}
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
          <ShippingRateForm
            slug={slug}
            currency={store.currency}
            languages={languages}
          />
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
                {rates.length > 0
                  ? `${rates.length} ${rates.length === 1 ? "rate" : "rates"}`
                  : "Free shipping"}
              </span>
              {cheapestDelivery ? (
                <span className="text-muted-foreground">
                  {cheapestDelivery.amount === 0
                    ? "Free delivery"
                    : `Delivery from ${formatRate(cheapestDelivery.amount)}`}
                </span>
              ) : null}
            </dd>
          </div>
          <div className="flex flex-col gap-1.5">
            <dt className="text-xs leading-4 text-muted-foreground">
              Ships to
            </dt>
            <dd className="font-medium text-foreground">
              {countries.length > 0
                ? formatCountries(countries, "en")
                : "Local pickup only"}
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
              Stripe Checkout offers up to {maxShippingRates} rates, delivery
              before pickup and cheapest first.
            </dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}
