import type { OwnerStore } from "@skateshop/db/dashboard";

import { formatPrice } from "@/lib/format";
import { getStripe } from "@/lib/stripe";
import { type StoreBalance, summarizeBalance } from "@/lib/stripe-balance";

const payoutDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

async function getStoreBalance(
  stripeAccountId: string,
  currency: string,
): Promise<StoreBalance | null> {
  const options = {
    stripeAccount: stripeAccountId,
    timeout: 4000,
    maxNetworkRetries: 0,
  };
  try {
    const stripe = getStripe();
    const [balance, pending, inTransit] = await Promise.all([
      stripe.balance.retrieve({}, options),
      stripe.payouts.list({ status: "pending", limit: 10 }, options),
      stripe.payouts.list({ status: "in_transit", limit: 10 }, options),
    ]);
    return summarizeBalance(
      balance,
      [...pending.data, ...inTransit.data],
      currency,
    );
  } catch (error) {
    console.error("Could not load the Stripe balance", error);
    return null;
  }
}

const amountClassName =
  "font-mono text-xl leading-7 font-medium tracking-[-0.03em] wrap-anywhere text-foreground tabular-nums sm:text-[1.75rem] sm:leading-8.5";
const noteClassName = "text-xs leading-4 text-muted-foreground";

export async function StripeBalanceStat({ store }: { store: OwnerStore }) {
  const balance = store.stripeAccountId
    ? await getStoreBalance(store.stripeAccountId, store.currency)
    : null;
  const note = !store.stripeAccountId
    ? "Set up payments to get paid"
    : !balance
      ? "Couldn't load from Stripe"
      : balance.nextPayoutAt
        ? `Next payout ${payoutDateFormatter.format(balance.nextPayoutAt)}`
        : "No payout on the way";

  return (
    <>
      <dd className={amountClassName}>
        {balance ? formatPrice(balance.amount, store.currency, "en") : "—"}
      </dd>
      <dd className={noteClassName}>{note}</dd>
    </>
  );
}

export function StripeBalanceStatFallback() {
  return (
    <>
      <dd className={amountClassName}>
        <span className="sr-only">Loading</span>
        <span aria-hidden="true" className="flex h-7 items-center sm:h-8.5">
          <span className="h-5.5 w-28 rounded-md bg-muted motion-safe:animate-pulse sm:h-7" />
        </span>
      </dd>
      <dd className={noteClassName} aria-hidden="true">
        <span className="flex h-4 items-center">
          <span className="h-3 w-32 rounded-sm bg-muted motion-safe:animate-pulse" />
        </span>
      </dd>
    </>
  );
}
