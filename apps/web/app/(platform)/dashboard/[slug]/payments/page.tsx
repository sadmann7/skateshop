import type { Metadata } from "next";

import { Suspense } from "react";

import { requireOwnerStore } from "@/lib/owner-store";

import { PageHeader } from "../page-header";
import { Skeleton } from "../skeleton";
import { PaymentsPanelLoader } from "./payments-panel-loader";

export const metadata: Metadata = { title: "Payments" };

export default function PaymentsPage({
  params,
}: PageProps<"/dashboard/[slug]/payments">) {
  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

  return (
    <main className="flex flex-col gap-6 md:gap-8">
      <PageHeader
        title="Payments"
        description="Your store sells through its own Stripe account. Money goes to you; skateshop never holds it."
      />
      {publishableKey ? (
        <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
          <PaymentsPanel params={params} publishableKey={publishableKey} />
        </Suspense>
      ) : (
        <p className="text-muted-foreground">
          Payments aren't configured on this deployment.
        </p>
      )}
    </main>
  );
}

async function PaymentsPanel({
  params,
  publishableKey,
}: Pick<PageProps<"/dashboard/[slug]/payments">, "params"> & {
  publishableKey: string;
}) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);

  return (
    <PaymentsPanelLoader
      slug={store.slug}
      publishableKey={publishableKey}
      canAcceptPayments={store.canAcceptPayments}
    />
  );
}
