import type { Metadata } from "next";

import { listDiscountCodes } from "@skateshop/db/discounts";
import { Button } from "@skateshop/ui/components/button";
import Link from "next/link";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { getStoreLanguages } from "@/lib/locales";
import { requireOwnerStore } from "@/lib/owner-store";

import { PageHeader } from "../page-header";
import { Skeleton } from "../skeleton";
import { DiscountList, NewDiscountButton } from "./discount-list";

export const metadata: Metadata = { title: "Discounts" };

type DiscountsPageProps = PageProps<"/dashboard/[slug]/discounts">;

export default function DiscountsPage({ params }: DiscountsPageProps) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8">
      <Suspense
        fallback={
          <>
            <PageHeader
              title="Discounts"
              description="Codes buyers enter in their cart for money off their order."
            />
            <Skeleton className="h-48 rounded-xl" />
          </>
        }
      >
        <Discounts params={params} />
      </Suspense>
    </main>
  );
}

async function Discounts({ params }: Pick<DiscountsPageProps, "params">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const db = await getDb();
  const discounts = await listDiscountCodes(db, store.id);
  const now = new Date();
  const canAddCodes = Boolean(store.stripeAccountId);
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
              Set up payments first
            </h2>
            <p className="text-sm leading-5 text-muted-foreground">
              Codes live in your store&apos;s Stripe account, so connect it
              before you add one.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            render={<Link href={`/dashboard/${slug}/payments`} />}
          >
            Set up payments
          </Button>
        </div>
      )}
    </>
  );
}
