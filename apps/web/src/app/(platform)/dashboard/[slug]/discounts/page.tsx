import type { Metadata } from "next";

import { listDiscountCodes } from "@skateshop/db/discounts";
import { canStoreRole } from "@skateshop/db/store-roles";
import { Button } from "@skateshop/ui/components/button";
import { Main } from "@skateshop/ui/components/main";
import Link from "next/link";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { getStoreLanguages } from "@/lib/locales";
import { requireStoreAccess } from "@/lib/store-access";

import { PageHeader } from "../page-header";
import { Skeleton } from "../skeleton";
import { DiscountList, NewDiscountButton } from "./discount-list";

export const metadata: Metadata = { title: "Discounts" };

type DiscountsPageProps = PageProps<"/dashboard/[slug]/discounts">;

export default function DiscountsPage({ params }: DiscountsPageProps) {
  return (
    <Main className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8">
      <Suspense
        fallback={
          <>
            <PageHeader
              title="Discounts"
              description="Codes buyers enter in their cart for money off their order."
              actions={<Skeleton className="h-8 w-25 rounded-md" />}
            />
            <div
              aria-busy="true"
              className="overflow-hidden rounded-xl border bg-card"
            >
              <div className="hidden h-9 grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)_5.5rem_6.5rem_2rem] items-center gap-4 border-b px-4 sm:grid">
                <Skeleton className="h-3 w-12" />
                <Skeleton className="h-3 w-18" />
                <Skeleton className="ms-auto h-3 w-10" />
                <Skeleton className="h-3 w-12" />
                <span />
              </div>
              <ul aria-hidden="true" className="flex flex-col divide-y">
                {Array.from({ length: 4 }).map((_, index) => (
                  <li
                    key={index}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)_5.5rem_6.5rem_2rem] sm:py-2.5"
                  >
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <div className="flex h-5 items-center">
                        <Skeleton className="h-3.5 w-24" />
                      </div>
                      <div className="flex h-4 items-center">
                        <Skeleton className="h-3 w-16" />
                      </div>
                    </div>
                    <div className="col-start-1 flex h-5 items-center sm:col-start-auto">
                      <Skeleton className="h-3.5 w-36" />
                    </div>
                    <div className="col-start-1 flex h-5 items-center sm:col-start-auto sm:justify-end">
                      <Skeleton className="h-3.5 w-10" />
                    </div>
                    <div className="col-start-2 row-start-1 flex h-4 items-center justify-self-end sm:col-start-auto sm:row-start-auto sm:justify-self-start">
                      <Skeleton className="h-3.5 w-14" />
                    </div>
                    <Skeleton className="col-start-2 row-span-2 row-start-2 size-8 justify-self-end rounded-md sm:col-start-auto sm:row-span-1 sm:row-start-auto" />
                  </li>
                ))}
              </ul>
            </div>
          </>
        }
      >
        <Discounts params={params} />
      </Suspense>
    </Main>
  );
}

async function Discounts({ params }: Pick<DiscountsPageProps, "params">) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "discounts");
  const db = await getDb();
  const discounts = await listDiscountCodes(db, store.id);
  const now = new Date();
  const canAddCodes = Boolean(store.stripeAccountId);
  const canManagePayments = canStoreRole(store.role, "payments");
  const [language] = getStoreLanguages(store);

  return (
    <>
      <PageHeader
        title="Discounts"
        description="Codes buyers enter in their cart for money off their order."
        actions={
          canAddCodes && discounts.length > 0 ? (
            <NewDiscountButton
              slug={slug}
              currency={store.currency}
              language={language}
            />
          ) : null
        }
      />
      {canAddCodes ? (
        <DiscountList
          slug={slug}
          currency={store.currency}
          language={language}
          discounts={discounts}
          now={now}
        />
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-xl border bg-card p-5 sm:p-6">
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-medium text-foreground">
              {canManagePayments
                ? "Set up payments first"
                : "Payments aren't set up yet"}
            </h2>
            <p className="text-sm leading-5 text-muted-foreground">
              {canManagePayments
                ? "Codes live in your store's Stripe account, so connect it before you add one."
                : "Codes live in the store's Stripe account, and only its owner can connect it."}
            </p>
          </div>
          {canManagePayments ? (
            <Button
              size="sm"
              variant="outline"
              render={<Link href={`/dashboard/${slug}/payments`} />}
            >
              Set up payments
            </Button>
          ) : null}
        </div>
      )}
    </>
  );
}
