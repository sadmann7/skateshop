import type { Metadata } from "next";

import { requireOwnerStore } from "@/lib/owner-store";

import { PaymentsPanelLoader } from "./payments-panel-loader";

export const metadata: Metadata = { title: "Payments" };

export default async function PaymentsPage({
  params,
}: PageProps<"/dashboard/[slug]/payments">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);

  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

  return (
    <main className="flex flex-col gap-6">
      <p className="text-muted-foreground">
        {store.canAcceptPayments
          ? "Your store can take payments. Payouts go to your Stripe account."
          : "Set up a Stripe account so your store can take payments. Stripe asks for your business and bank details."}
      </p>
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
