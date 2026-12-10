import type { Stripe } from "stripe";

import { env as publicEnv } from "@skateshop/env/client";
import { env } from "@skateshop/env/server";

type PaymentsAccount = Pick<
  Stripe.Account,
  "charges_enabled" | "payouts_enabled" | "details_submitted"
> & {
  requirements?:
    | (Pick<
        Stripe.Account.Requirements,
        "currently_due" | "past_due" | "current_deadline" | "disabled_reason"
      > & {
        errors?: Pick<Stripe.Account.Requirements.Error, "reason">[] | null;
      })
    | null;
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
  bankName: string | null;
  last4: string;
  hasFailed: boolean;
}

export interface PaymentsState {
  status: PaymentsStatus;
  canTakePayments: boolean;
  canPayOut: boolean;
  deadline: number | null;
  dueItems: string[];
  dueReason: string | null;
}

const dueItemNames: [test: (requirement: string) => boolean, name: string][] = [
  [
    (item) =>
      item.startsWith("business_profile") ||
      item.startsWith("company") ||
      item === "business_type",
    "Business details",
  ],
  [(item) => item.includes(".dob"), "Your date of birth"],
  [
    (item) =>
      item.includes("verification.document") ||
      item.includes("verification.additional_document"),
    "A photo of your ID",
  ],
  [
    (item) => item.includes("id_number") || item.includes("ssn_last_4"),
    "Your ID number",
  ],
  [
    (item) => item.startsWith("external_account"),
    "The bank account payouts go to",
  ],
  [(item) => item.startsWith("tos_acceptance"), "Stripe's terms of service"],
];

export function getDueItems(requirements: string[]) {
  const names = new Set<string>();
  for (const requirement of requirements) {
    const match = dueItemNames.find(([test]) => test(requirement));
    names.add(match ? match[1] : "Personal details");
  }
  return [...names];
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
  const dueItems = getDueItems([
    ...(requirements?.past_due ?? []),
    ...(requirements?.currently_due ?? []),
  ]);
  const dueReason = requirements?.errors?.[0]?.reason ?? null;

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

  return {
    status,
    canTakePayments,
    canPayOut: account.payouts_enabled,
    deadline,
    dueItems,
    dueReason,
  };
}

export function getPaymentsSetupStep(
  hasAccount: boolean,
  state: Pick<PaymentsState, "status" | "canTakePayments"> | null,
) {
  if (!hasAccount) return "start";
  if (!state) return null;
  if (state.status === "not-started") return "continue";
  if (state.status === "needs-details" && !state.canTakePayments) {
    return "continue";
  }
  return null;
}

interface ExternalAccount {
  object: string;
  currency?: string | null;
  default_for_currency?: boolean | null;
  last4: string;
  status?: string | null;
  bank_name?: string | null;
}

const lowercaseBankWords = new Set(["of", "and", "the", "de", "du", "la"]);

export function formatBankName(name: string) {
  if (name !== name.toUpperCase()) return name;
  return name
    .split(" ")
    .map((word, index) => {
      const lower = word.toLowerCase();
      if (index > 0 && lowercaseBankWords.has(lower)) return lower;
      if (word.length <= 3 && /^\p{L}+$/u.test(word)) return word;
      return lower.replace(/(?<![\p{L}'’])\p{L}/gu, (letter) =>
        letter.toUpperCase(),
      );
    })
    .join(" ");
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
    bankName: payoutAccount.bank_name
      ? formatBankName(payoutAccount.bank_name)
      : null,
    last4: payoutAccount.last4,
    hasFailed:
      payoutAccount.status === "errored" ||
      payoutAccount.status === "verification_failed",
  };
}

type BalanceFunds = Pick<Stripe.Balance.Available, "amount" | "currency">;
type PayoutSource = Pick<
  Stripe.Payout,
  "id" | "amount" | "currency" | "arrival_date" | "status" | "destination"
>;

export interface PayoutRow {
  id: string;
  amount: number;
  arrivalDate: number;
  status: string;
  destinationLast4: string | null;
}

export interface PayoutsSummary {
  available: number;
  pending: number;
  onTheWay: PayoutRow | null;
  payouts: PayoutRow[];
}

function getLast4(destination: PayoutSource["destination"]) {
  if (typeof destination !== "object" || destination === null) return null;
  return "last4" in destination ? destination.last4 : null;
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
      destinationLast4: getLast4(payout.destination),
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
  pending: "Scheduled",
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
    env.STRIPE_SECRET_KEY ??
    publicEnv.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ??
    ""
  ).includes("_test_"),
) {
  return `https://dashboard.stripe.com/${encodeURIComponent(stripeAccountId)}${isTestMode ? "/test" : ""}`;
}
