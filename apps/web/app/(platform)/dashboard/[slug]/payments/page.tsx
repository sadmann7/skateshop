import type { Metadata } from "next";

import { requireOwnerStore } from "@/lib/owner-store";

import { PageHeader } from "../page-header";
import { PaymentsPanelLoader } from "./payments-panel-loader";

export const metadata: Metadata = { title: "Payments" };

export default async function PaymentsPage({
  params,
}: PageProps<"/dashboard/[slug]/payments">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);

  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

  return (
    <main className="flex flex-col gap-6 md:gap-8">
      <PageHeader
        title="Payments"
        description={`${store.name} sells through its own Stripe account. Money goes to you; skateshop never holds it.`}
      />
      {publishableKey ? (
        <PaymentsPanelLoader
          slug={store.slug}
          publishableKey={publishableKey}
          canAcceptPayments={store.canAcceptPayments}
        />
      ) : (
        <p className="text-muted-foreground">
          Payments aren't configured on this deployment.
        </p>
      )}
    </main>
  );
}
