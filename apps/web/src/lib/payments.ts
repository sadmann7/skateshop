import type { Stripe } from "stripe";

type PaymentsAccount = Pick<
  Stripe.Account,
  "charges_enabled" | "payouts_enabled" | "details_submitted"
> & {
  requirements?: Pick<
    Stripe.Account.Requirements,
    "currently_due" | "past_due" | "current_deadline" | "disabled_reason"
  > | null;
};

export type PaymentsStatus =
  | "taking-payments"
  | "needs-details"
  | "payouts-paused"
  | "in-review"
  | "disabled"
  | "not-started";

export interface PayoutAccount {
  kind: "card" | "bank account";
  last4: string;
  hasFailed: boolean;
}

export interface PaymentsState {
  status: PaymentsStatus;
  canTakePayments: boolean;
  deadline: number | null;
}

const reviewReasons = new Set([
  "requirements.pending_verification",
  "under_review",
  "listed",
]);

export function getPaymentsState(
  account: PaymentsAccount,
  payoutAccount: PayoutAccount | null = null,
): PaymentsState {
  const requirements = account.requirements;
  const isDue =
    (requirements?.currently_due?.length ?? 0) > 0 ||
    (requirements?.past_due?.length ?? 0) > 0;
  const deadline = requirements?.current_deadline
    ? requirements.current_deadline * 1000
    : null;
  const disabledReason = requirements?.disabled_reason ?? null;
  const canTakePayments = account.charges_enabled;

  let status: PaymentsStatus;
  if (disabledReason?.startsWith("rejected.")) {
    status = "disabled";
  } else if (!account.details_submitted && !account.charges_enabled) {
    status = "not-started";
  } else if (isDue) {
    status = "needs-details";
  } else if (!account.charges_enabled) {
    status =
      disabledReason && !reviewReasons.has(disabledReason)
        ? "disabled"
        : "in-review";
  } else if (!account.payouts_enabled || payoutAccount?.hasFailed) {
    status = "payouts-paused";
  } else {
    status = "taking-payments";
  }

  return { status, canTakePayments, deadline };
}

interface ExternalAccount {
  object: string;
  currency?: string | null;
  default_for_currency?: boolean | null;
  last4: string;
  status?: string | null;
}

export function getPayoutAccount(
  externalAccounts: ExternalAccount[],
  currency: string,
): PayoutAccount | null {
  const payoutAccount = externalAccounts.find(
    (external) =>
      external.currency === currency && external.default_for_currency,
  );
  if (!payoutAccount) return null;
  return {
    kind: payoutAccount.object === "card" ? "card" : "bank account",
    last4: payoutAccount.last4,
    hasFailed:
      payoutAccount.status === "errored" ||
      payoutAccount.status === "verification_failed",
  };
}

type BalanceFunds = Pick<Stripe.Balance.Available, "amount" | "currency">;
type PayoutSource = Pick<
  Stripe.Payout,
  "id" | "amount" | "currency" | "arrival_date" | "status"
>;

export interface PayoutRow {
  id: string;
  amount: number;
  arrivalDate: number;
  status: string;
}

export interface PayoutsSummary {
  available: number;
  pending: number;
  onTheWay: PayoutRow | null;
  payouts: PayoutRow[];
}

function isOnTheWay(payout: { status: string }) {
  return payout.status === "pending" || payout.status === "in_transit";
}

function sumFunds(funds: BalanceFunds[], currency: string) {
  return funds
    .filter((entry) => entry.currency === currency)
    .reduce((sum, entry) => sum + entry.amount, 0);
}

export function summarizePayouts(
  balance: { available: BalanceFunds[]; pending: BalanceFunds[] },
  payouts: PayoutSource[],
  currency: string,
  limit = 5,
): PayoutsSummary {
  const rows = payouts
    .filter((payout) => payout.currency === currency)
    .map((payout) => ({
      id: payout.id,
      amount: payout.amount,
      arrivalDate: payout.arrival_date * 1000,
      status: payout.status,
    }));
  const upcoming = rows
    .filter(isOnTheWay)
    .sort((a, b) => a.arrivalDate - b.arrivalDate);
  const recent = rows
    .filter((row) => !isOnTheWay(row))
    .sort((a, b) => b.arrivalDate - a.arrivalDate);

  return {
    available: sumFunds(balance.available, currency),
    pending: sumFunds(balance.pending, currency),
    onTheWay: upcoming[0] ?? null,
    payouts: [...upcoming, ...recent].slice(0, limit),
  };
}

const payoutStatusLabels: Record<string, string> = {
  paid: "Paid",
  pending: "Pending",
  in_transit: "In transit",
  failed: "Failed",
  canceled: "Canceled",
};

export function getPayoutStatusLabel(status: string) {
  return payoutStatusLabels[status] ?? status;
}

const weekdayNames: Record<string, string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};

export function describePayoutSchedule(
  schedule:
    | Pick<
        Stripe.Account.Settings.Payouts.Schedule,
        "interval" | "weekly_anchor" | "monthly_anchor"
      >
    | null
    | undefined,
) {
  switch (schedule?.interval) {
    case "daily":
      return "every day";
    case "weekly":
      return schedule.weekly_anchor && weekdayNames[schedule.weekly_anchor]
        ? `every ${weekdayNames[schedule.weekly_anchor]}`
        : "every week";
    case "monthly":
      return schedule.monthly_anchor
        ? `on day ${schedule.monthly_anchor} of each month`
        : "every month";
    default:
      return null;
  }
}

export function getStripeDashboardUrl(
  stripeAccountId: string,
  isTestMode = (
    process.env.STRIPE_SECRET_KEY ??
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ??
    ""
  ).includes("_test_"),
) {
  return `https://dashboard.stripe.com/${encodeURIComponent(stripeAccountId)}${isTestMode ? "/test" : ""}`;
}
