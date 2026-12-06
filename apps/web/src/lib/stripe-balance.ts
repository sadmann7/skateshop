import type { Stripe } from "stripe";

type BalanceFunds = Pick<Stripe.Balance.Available, "amount" | "currency">;
type UpcomingPayout = Pick<
  Stripe.Payout,
  "arrival_date" | "currency" | "status"
>;

export interface StoreBalance {
  amount: number;
  nextPayoutAt: Date | null;
}

export function summarizeBalance(
  balance: { available: BalanceFunds[]; pending: BalanceFunds[] },
  payouts: UpcomingPayout[],
  currency: string,
): StoreBalance {
  const amount = [...balance.available, ...balance.pending]
    .filter((funds) => funds.currency === currency)
    .reduce((sum, funds) => sum + funds.amount, 0);
  const nextArrival = payouts
    .filter(
      (payout) =>
        payout.currency === currency &&
        (payout.status === "pending" || payout.status === "in_transit"),
    )
    .map((payout) => payout.arrival_date)
    .sort((a, b) => a - b)[0];

  return {
    amount,
    nextPayoutAt:
      nextArrival === undefined ? null : new Date(nextArrival * 1000),
  };
}
