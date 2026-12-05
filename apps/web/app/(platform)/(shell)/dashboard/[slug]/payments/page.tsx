import type { Metadata } from "next";

import { auth } from "@clerk/nextjs/server";
import { getOwnerStore } from "@skateshop/db/dashboard";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getDb } from "@/lib/db";

import { PaymentsPanelLoader } from "./payments-panel-loader";

export const metadata: Metadata = { title: "Payments" };

export default async function PaymentsPage({
  params,
}: PageProps<"/dashboard/[slug]/payments">) {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();

  const { slug } = await params;
  const store = await getOwnerStore(getDb(), userId, slug);
  if (!store) notFound();

  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-10">
      <div className="flex flex-col gap-2">
        <Link href="/dashboard" className="text-sm text-muted-foreground">
          Your stores
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">
          Payments for {store.name}
        </h1>
        <p className="text-muted-foreground">
          {store.canAcceptPayments
            ? "Your store can take payments. Payouts go to your Stripe account."
            : "Set up a Stripe account so your store can take payments. Stripe asks for your business and bank details."}
        </p>
      </div>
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
