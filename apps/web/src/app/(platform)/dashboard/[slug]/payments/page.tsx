import type { Metadata } from "next";

import { cn } from "@skateshop/ui/lib/utils";
import { ArrowUpRightIcon } from "lucide-react";
import { type ReactNode, Suspense } from "react";

import { formatPrice } from "@/lib/format";
import { requireOwnerStore } from "@/lib/owner-store";
import {
  getPayoutStatusLabel,
  getStripeDashboardUrl,
  type PaymentsStatus,
} from "@/lib/payments";
import { getStorePayments, type StorePayments } from "@/lib/stripe-payments";

import { PageHeader } from "../page-header";
import { Skeleton } from "../skeleton";
import { PaymentsOnboardingLoader } from "./payments-onboarding-loader";

export const metadata: Metadata = { title: "Payments" };

type PaymentsParams = PageProps<"/dashboard/[slug]/payments">["params"];

const dayFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export default function PaymentsPage({
  params,
}: PageProps<"/dashboard/[slug]/payments">) {
  return (
    <main className="flex flex-col gap-6 md:gap-8">
      <PageHeader
        title="Payments"
        description="Your store sells through its own Stripe account. Money goes to you; skateshop never holds it."
      />
      <Suspense fallback={<PaymentsSkeleton />}>
        <Payments params={params} />
      </Suspense>
    </main>
  );
}

function PaymentsLayout({
  status,
  aside,
  children,
}: {
  status: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:gap-y-5">
      <div className="lg:col-start-2 lg:row-start-1">{status}</div>
      <div className="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        {children}
      </div>
      {aside ? (
        <div className="flex flex-col gap-5 lg:col-start-2 lg:row-start-2">
          {aside}
        </div>
      ) : null}
    </div>
  );
}

function PaymentsSkeleton() {
  return (
    <PaymentsLayout status={<Skeleton className="h-27 rounded-xl" />}>
      <Skeleton className="h-80 rounded-xl" />
    </PaymentsLayout>
  );
}

async function loadPayments(stripeAccountId: string, currency: string) {
  try {
    return await getStorePayments(stripeAccountId, currency);
  } catch (error) {
    console.error("Could not load payments from Stripe", error);
    return null;
  }
}

async function Payments({ params }: { params: PaymentsParams }) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  const payments = store.stripeAccountId
    ? await loadPayments(store.stripeAccountId, store.currency)
    : null;
  const status: PageStatus = payments
    ? payments.status
    : store.stripeAccountId
      ? "unavailable"
      : "not-started";
  const isSetupDue = status === "not-started" || status === "needs-details";

  return (
    <PaymentsLayout
      status={<StatusCard status={status} payments={payments} />}
      aside={
        <>
          {status === "not-started" ? (
            <AsideSection title="Have these ready">
              <ul className="flex flex-col gap-1">
                <li>A photo ID</li>
                <li>The bank account payouts go to</li>
                <li>Your business address</li>
              </ul>
            </AsideSection>
          ) : store.stripeAccountId ? (
            <AsideSection title="Manage everything else">
              <p>
                Refunds, disputes, tax and bank details live in your Stripe
                Dashboard.{" "}
                <a
                  href={getStripeDashboardUrl(store.stripeAccountId)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 whitespace-nowrap text-foreground underline underline-offset-2 hover:decoration-2 focus-visible:rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  Open Stripe
                  <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </p>
            </AsideSection>
          ) : null}
          <AsideSection title="Fees" isSeparated>
            <p>
              Stripe charges its standard fees. skateshop adds nothing on top.
            </p>
          </AsideSection>
        </>
      }
    >
      {payments && status !== "not-started" ? (
        <PayoutsCard payments={payments} currency={store.currency} />
      ) : null}
      {store.stripeAccountId && !payments ? (
        <p
          role="alert"
          className="rounded-xl border border-border p-5 text-sm leading-5 text-muted-foreground"
        >
          Stripe didn't answer, so your balance and payouts aren't shown. Reload
          the page to try again.
        </p>
      ) : null}
      {isSetupDue ? (
        <section
          aria-labelledby="payments-setup-heading"
          className="flex flex-col gap-5 rounded-xl border border-border p-5 sm:p-7"
        >
          <h2
            id="payments-setup-heading"
            className="text-lg leading-5.5 font-semibold text-foreground"
          >
            {status === "not-started" ? "Set up payments" : "Finish setup"}
          </h2>
          {publishableKey ? (
            <PaymentsOnboardingLoader
              slug={store.slug}
              publishableKey={publishableKey}
            />
          ) : (
            <p className="text-sm leading-5 text-muted-foreground">
              Payments aren't configured on this deployment.
            </p>
          )}
        </section>
      ) : null}
    </PaymentsLayout>
  );
}

type PageStatus = PaymentsStatus | "unavailable";

const statusCopy: Record<
  PageStatus,
  { title: string; tone: "success" | "warning" | "neutral" }
> = {
  "taking-payments": { title: "Taking payments", tone: "success" },
  "needs-details": { title: "Stripe needs a few details", tone: "warning" },
  "payouts-paused": { title: "Payouts paused", tone: "warning" },
  "in-review": { title: "Stripe is checking your details", tone: "neutral" },
  disabled: { title: "Stripe paused this account", tone: "warning" },
  unavailable: { title: "Payment status unavailable", tone: "neutral" },
  "not-started": { title: "Not taking payments yet", tone: "warning" },
};

function getStatusDescription(
  status: PageStatus,
  payments: StorePayments | null,
) {
  switch (status) {
    case "taking-payments": {
      const payoutAccount = payments?.payoutAccount;
      if (!payoutAccount) return "Card payments are on.";
      const destination = `the ${payoutAccount.kind} ending ${payoutAccount.last4}`;
      return payments.schedule
        ? `Card payments are on. Payouts go to ${destination} ${payments.schedule}.`
        : `Card payments are on. Payouts go to ${destination} when you start one in Stripe.`;
    }
    case "needs-details":
      if (!payments?.canTakePayments) {
        return "Buyers can't pay until you finish setup.";
      }
      return payments.deadline
        ? `Card payments stay on until ${dayFormatter.format(payments.deadline)}. Finish setup to keep them on.`
        : "Finish setup so Stripe keeps payments and payouts on.";
    case "payouts-paused": {
      const payoutAccount = payments?.payoutAccount;
      return payoutAccount?.hasFailed
        ? `Card payments are on, but Stripe couldn't pay out to the ${payoutAccount.kind} ending ${payoutAccount.last4}. Update it in Stripe.`
        : "Card payments are on, but Stripe is holding payouts. Open Stripe to see why.";
    }
    case "in-review":
      return "This usually takes a few minutes. The store takes orders as soon as Stripe is done.";
    case "disabled":
      return "Buyers can't pay right now. Open Stripe to see why and what to do next.";
    case "unavailable":
      return "Reload the page to check again.";
    case "not-started":
      return "Buyers see your products, but the Buy button says the store isn't taking orders.";
  }
}

function StatusCard({
  status,
  payments,
}: {
  status: PageStatus;
  payments: StorePayments | null;
}) {
  const { title, tone } = statusCopy[status];

  return (
    <section
      aria-label="Payments status"
      className={cn(
        "flex flex-col gap-2.5 rounded-xl p-4",
        tone === "success" && "bg-success/8",
        tone === "warning" && "bg-warning/10",
        tone === "neutral" && "bg-muted",
      )}
    >
      <p className="flex items-center gap-2 text-sm leading-4.5 font-medium text-foreground">
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            tone === "success" && "bg-success",
            tone === "warning" && "bg-warning",
            tone === "neutral" && "bg-muted-foreground",
          )}
        />
        {title}
      </p>
      <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
        {getStatusDescription(status, payments)}
      </p>
    </section>
  );
}

function AsideSection({
  title,
  isSeparated = false,
  children,
}: {
  title: string;
  isSeparated?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "flex flex-col gap-2.5 text-[0.8125rem] leading-4.5 text-muted-foreground",
        isSeparated && "border-t border-border pt-4",
      )}
    >
      <h2 className="text-sm leading-4.5 font-medium text-foreground">
        {title}
      </h2>
      {children}
    </section>
  );
}

function PayoutsCard({
  payments,
  currency,
}: {
  payments: StorePayments;
  currency: string;
}) {
  const { onTheWay } = payments;

  return (
    <section
      aria-labelledby="payouts-heading"
      className="flex flex-col gap-5 rounded-xl border border-border p-5 sm:p-7"
    >
      <div className="flex flex-col gap-1.5">
        <h2
          id="payouts-heading"
          className="text-lg leading-5.5 font-semibold text-foreground"
        >
          {onTheWay
            ? `${formatPrice(onTheWay.amount, currency, "en")} on the way`
            : "No payout on the way"}
        </h2>
        <p className="text-sm leading-4.5 text-muted-foreground">
          {onTheWay
            ? `Expected in your bank on ${dayFormatter.format(onTheWay.arrivalDate)}`
            : payments.status === "payouts-paused"
              ? "Payouts start again once Stripe can pay you out."
              : payments.schedule
                ? `Stripe pays out ${payments.schedule} once funds are available.`
                : "Payouts are manual. Start one from your Stripe Dashboard."}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-1">
          <dt className="text-xs leading-4 text-muted-foreground">Available</dt>
          <dd className="font-mono text-base leading-5 text-foreground tabular-nums">
            {formatPrice(payments.available, currency, "en")}
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-xs leading-4 text-muted-foreground">Pending</dt>
          <dd className="font-mono text-base leading-5 text-foreground tabular-nums">
            {formatPrice(payments.pending, currency, "en")}
          </dd>
        </div>
      </dl>
      {payments.payouts.length > 0 ? (
        <ul aria-label="Payouts" className="flex flex-col">
          {payments.payouts.map((payout) => (
            <li
              key={payout.id}
              className="flex h-11 shrink-0 items-center justify-between gap-4 border-t border-border text-sm leading-4.5 text-foreground last:border-b"
            >
              <span>
                {dayFormatter.format(payout.arrivalDate)} ·{" "}
                <span
                  className={cn(
                    payout.status === "failed" && "text-destructive",
                  )}
                >
                  {getPayoutStatusLabel(payout.status)}
                </span>
              </span>
              <span className="font-mono text-[0.8125rem] leading-4 tabular-nums">
                {formatPrice(payout.amount, currency, "en")}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t border-border pt-4 text-sm leading-4.5 text-muted-foreground">
          No payouts yet. They show here once Stripe sends one.
        </p>
      )}
    </section>
  );
}
