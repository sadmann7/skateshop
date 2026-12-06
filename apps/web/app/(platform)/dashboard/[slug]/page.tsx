import type { Metadata } from "next";

import { getStoreOverview } from "@skateshop/db/overview";
import { headers } from "next/headers";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
import { getStripe } from "@/lib/stripe";
import { type StoreBalance, summarizeBalance } from "@/lib/stripe-balance";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { OverviewDashboard } from "./overview-dashboard";
import { SetupChecklist } from "./setup-checklist";

export const metadata: Metadata = { title: "Overview" };

async function getStoreBalance(store: {
  stripeAccountId: string | null;
  currency: string;
}): Promise<StoreBalance | null> {
  if (!store.stripeAccountId) return null;

  const stripe = getStripe();
  const options = { stripeAccount: store.stripeAccountId };
  try {
    const [balance, pending, inTransit] = await Promise.all([
      stripe.balance.retrieve({}, options),
      stripe.payouts.list({ status: "pending", limit: 10 }, options),
      stripe.payouts.list({ status: "in_transit", limit: 10 }, options),
    ]);
    return summarizeBalance(
      balance,
      [...pending.data, ...inTransit.data],
      store.currency,
    );
  } catch (error) {
    console.error("Could not load the Stripe balance", error);
    return null;
  }
}

export default async function StoreOverviewPage({
  params,
}: PageProps<"/dashboard/[slug]">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const [overview, balance, requestHeaders] = await Promise.all([
    getStoreOverview(getDb(), store),
    getStoreBalance(store),
    headers(),
  ]);

  const host = requestHeaders.get("host") ?? "";
  const storeUrl = getStoreUrl(store.slug, host, getRootDomain());
  const storeHost = storeUrl.replace(/^https?:\/\//, "");

  const isSettingUp =
    (!store.canAcceptPayments || overview.activeProductCount === 0) &&
    overview.totalPaidOrders === 0;

  if (isSettingUp) {
    return (
      <SetupChecklist
        store={store}
        storeUrl={storeUrl}
        storeHost={storeHost}
        productCount={overview.productCount}
        activeProductCount={overview.activeProductCount}
      />
    );
  }

  return (
    <OverviewDashboard
      store={store}
      storeUrl={storeUrl}
      overview={overview}
      balance={balance}
    />
  );
}
