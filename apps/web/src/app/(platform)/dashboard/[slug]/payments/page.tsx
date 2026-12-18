import type { Metadata } from "next";

import { env as publicEnv } from "@skateshop/env/client";
import { buttonVariants } from "@skateshop/ui/components/button";
import { Main } from "@skateshop/ui/components/main";
import { cn } from "@skateshop/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { type ReactNode, Suspense } from "react";

import { formatPrice } from "@/lib/format";
import {
  getPaymentsSetupStep,
  getPayoutStatusLabel,
  getStripeDashboardUrl,
  type PaymentsStatus,
} from "@/lib/payments";
import { requireStoreAccess } from "@/lib/store-access";
import { getStorePayments, type StorePayments } from "@/lib/stripe-payments";

import { PageHeader } from "../page-header";
import { Skeleton } from "../skeleton";
import { PaymentsSetup } from "./payments-setup";

export const metadata: Metadata = { title: "Payments" };

type PaymentsParams = PageProps<"/dashboard/[slug]/payments">["params"];
type Tone = "success" | "warning" | "destructive" | "neutral";
type SetupStep = ReturnType<typeof getPaymentsSetupStep>;

const dayFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const regionNames = new Intl.DisplayNames("en", { type: "region" });
const dayInMs = 24 * 60 * 60 * 1000;
const stripeSupportUrl = "https://support.stripe.com/contact";
const stripeVerificationUrl =
  "https://support.stripe.com/questions/know-your-customer-obligations";

const cardClassName = "rounded-xl border border-border bg-card";
const linkClassName =
  "inline-flex items-center rounded-sm text-[0.8125rem] leading-5 font-medium whitespace-nowrap text-foreground underline decoration-1 underline-offset-3 transition-colors hover:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";
const actionClassName = buttonVariants({
  className: "rounded-md px-3 text-[0.8125rem]",
});

export default function PaymentsPage({
  params,
}: PageProps<"/dashboard/[slug]/payments">) {
  return (
    <Main className="mx-auto flex w-full max-w-5xl flex-col gap-4 sm:gap-7">
      <PageHeader
        title="Payments"
        description="Your store sells through its own Stripe account. Money goes to you; skateshop never holds it."
      />
      <Suspense fallback={<PaymentsSkeleton />}>
        <Payments params={params} />
      </Suspense>
    </Main>
  );
}

function PaymentsLayout({
  aside,
  children,
}: {
  aside: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-10">
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
      <div className="flex flex-col gap-4 lg:sticky lg:top-7">{aside}</div>
    </div>
  );
}

function PaymentsSkeleton() {
  return (
    <div aria-busy="true">
      <PaymentsLayout
        aside={
          <div aria-hidden="true" className="contents">
            <div className="flex flex-col gap-1.5 border-t border-border pt-4">
              <Skeleton className="h-5 w-40" />
              <div className="flex flex-col">
                <div className="flex h-5 items-center">
                  <Skeleton className="h-3.5 w-full" />
                </div>
                <div className="flex h-5 items-center">
                  <Skeleton className="h-3.5 w-full" />
                </div>
                <div className="flex h-5 items-center">
                  <Skeleton className="h-3.5 w-40" />
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-1.5 border-t border-border pt-4">
              <Skeleton className="h-5 w-14" />
              <div className="flex flex-col">
                <div className="flex h-5 items-center">
                  <Skeleton className="h-3.5 w-full" />
                </div>
                <div className="flex h-5 items-center">
                  <Skeleton className="h-3.5 w-44" />
                </div>
              </div>
            </div>
          </div>
        }
      >
        <div
          aria-hidden="true"
          className={cn(cardClassName, "flex flex-col gap-4 p-5")}
        >
          <Skeleton className="h-5.5 w-36" />
          <div className="flex flex-col">
            <div className="flex h-5.5 items-center">
              <Skeleton className="h-4 w-full" />
            </div>
            <div className="flex h-5.5 items-center">
              <Skeleton className="h-4 w-56" />
            </div>
          </div>
          <Skeleton className="h-5 w-40" />
        </div>
        <div aria-hidden="true" className={cn(cardClassName, "p-5")}>
          <div className="grid gap-4 sm:grid-cols-3 sm:gap-6">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="flex flex-col gap-1">
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-8 w-24" />
                <Skeleton className="h-4 w-32" />
              </div>
            ))}
          </div>
        </div>
        <div
          aria-hidden="true"
          className={cn(cardClassName, "flex flex-col overflow-clip")}
        >
          <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-5">
            <Skeleton className="h-5.5 w-20" />
            <Skeleton className="h-4 w-36" />
          </div>
          <div className="mx-4 mb-4 flex flex-col items-center gap-1.5 rounded-lg border border-border px-6 py-6 sm:mx-5 sm:mb-5">
            <Skeleton className="h-5 w-28" />
            <div className="flex w-full max-w-90 flex-col items-center">
              <div className="flex h-5 w-full items-center justify-center">
                <Skeleton className="h-3.5 w-full" />
              </div>
              <div className="flex h-5 w-full items-center justify-center">
                <Skeleton className="h-3.5 w-56" />
              </div>
            </div>
          </div>
        </div>
      </PaymentsLayout>
    </div>
  );
}

type LoadedPayments = StorePayments & { daysLeft: number | null };

async function loadPayments(stripeAccountId: string, currency: string) {
  try {
    const payments = await getStorePayments(stripeAccountId, currency);
    const daysLeft = payments.deadline
      ? Math.max(0, Math.ceil((payments.deadline - Date.now()) / dayInMs))
      : null;
    return { ...payments, daysLeft };
  } catch (error) {
    console.error("Could not load payments from Stripe", error);
    return null;
  }
}

function ExternalLink({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={linkClassName}>
      {children} ↗<span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

function ExternalAction({
  href,
  children,
}: {
  href: string;
  children: string;
}) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={actionClassName}>
      {children} ↗<span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

async function Payments({ params }: { params: PaymentsParams }) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "payments");
  const publishableKey = publicEnv.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? null;
  const payments = store.stripeAccountId
    ? await loadPayments(store.stripeAccountId, store.currency)
    : null;
  const status: PaymentsStatus | "unavailable" = payments
    ? payments.status
    : store.stripeAccountId
      ? "unavailable"
      : "not-started";
  const dashboardUrl = store.stripeAccountId
    ? getStripeDashboardUrl(store.stripeAccountId)
    : null;
  const setupStep = getPaymentsSetupStep(
    store.stripeAccountId !== null,
    payments,
  );
  const isBlockedBySetup = setupStep !== null;

  const fees = (
    <AsideSection title="Fees">
      Stripe&apos;s standard pricing. skateshop adds nothing on top.
    </AsideSection>
  );
  const haveTheseReady = (
    <AsideSection title="Have these ready">
      A photo ID, your date of birth, and the bank account payouts go to. About
      5 minutes.
    </AsideSection>
  );

  return (
    <PaymentsLayout
      aside={
        <>
          {isBlockedBySetup ? (
            <AsideSection title="Not taking payments yet">
              Buyers see your products, but the Buy button says the store
              isn&apos;t taking orders.
            </AsideSection>
          ) : null}
          {isBlockedBySetup ? haveTheseReady : null}
          {!isBlockedBySetup && dashboardUrl ? (
            <AsideSection title="Bank, tax and disputes">
              Bank details, tax forms, refunds and disputes live in your Stripe
              dashboard.{" "}
              <ExternalLink href={dashboardUrl}>
                Open Stripe dashboard
              </ExternalLink>
            </AsideSection>
          ) : null}
          {fees}
        </>
      }
    >
      <StatusSection
        status={status}
        setupStep={setupStep}
        payments={payments}
        slug={store.slug}
        publishableKey={publishableKey}
        dashboardUrl={dashboardUrl}
        storeCountry={store.country}
        storeCurrency={store.currency}
      />
      {payments && !isBlockedBySetup ? (
        <>
          <BalanceCard payments={payments} currency={store.currency} />
          <PayoutsCard payments={payments} currency={store.currency} />
        </>
      ) : null}
    </PaymentsLayout>
  );
}

function StatusSection({
  status,
  setupStep,
  payments,
  slug,
  publishableKey,
  dashboardUrl,
  storeCountry,
  storeCurrency,
}: {
  status: PaymentsStatus | "unavailable";
  setupStep: SetupStep;
  payments: LoadedPayments | null;
  slug: string;
  publishableKey: string | null;
  dashboardUrl: string | null;
  storeCountry: string;
  storeCurrency: string;
}) {
  if (setupStep === "start") {
    return (
      <PaymentsSetup
        slug={slug}
        publishableKey={publishableKey}
        label="Set up payments"
        note={`Store country: ${regionNames.of(storeCountry.toUpperCase()) ?? storeCountry} · ${storeCurrency.toUpperCase()}`}
        labelledBy="payments-connect-heading"
        className="gap-5 p-6"
      >
        <div
          aria-hidden="true"
          className="flex size-10 items-center justify-center rounded-[0.625rem] bg-[oklch(0.578_0.235_278.291)] text-lg leading-10 font-bold text-white"
        >
          S
        </div>
        <div className="flex flex-col gap-1">
          <h2
            id="payments-connect-heading"
            className="text-lg leading-6.5 font-medium tracking-[-0.012em] text-foreground"
          >
            Take payments with Stripe
          </h2>
          <p className="text-sm leading-5.5 text-soft-foreground">
            Set up a Stripe account to start selling. Until then buyers can
            browse but not check out.
          </p>
        </div>
        <BenefitList
          items={[
            "Buyers pay by card, Apple Pay and Google Pay.",
            "Money goes to your own Stripe account. skateshop never holds it.",
            "Stripe pays out to your bank on a schedule you pick.",
          ]}
        />
      </PaymentsSetup>
    );
  }

  if (status === "unavailable" || !payments) {
    return (
      <StatusCard tone="neutral" title="Payment status unavailable">
        <p role="alert">
          Stripe didn&apos;t answer, so your status, balance and payouts
          aren&apos;t shown. Reload the page to check again.
        </p>
      </StatusCard>
    );
  }

  const { payoutAccount } = payments;
  const destination = payoutAccount
    ? `${payoutAccount.bankName ?? `the ${payoutAccount.kind}`}\u00a0••••\u00a0${payoutAccount.last4}`
    : null;
  const openStripe = dashboardUrl ? (
    <ExternalLink href={dashboardUrl}>Open Stripe dashboard</ExternalLink>
  ) : null;

  if (setupStep === "continue") {
    return (
      <PaymentsSetup
        slug={slug}
        publishableKey={publishableKey}
        ariaLabel="Payments status"
        className="gap-4 p-5"
      >
        <StatusHeading
          tone="warning"
          title={
            status === "not-started"
              ? "Continue setup"
              : "Stripe needs a few details"
          }
        />
        <StatusBody>
          {status === "not-started"
            ? "Your Stripe account is started. Pick up where you left off; until Stripe has your details, buyers can browse but not check out."
            : "Until these are in, buyers see your products but can't check out."}
        </StatusBody>
        {payments.dueItems.length > 0 ? (
          <Checklist items={payments.dueItems} />
        ) : null}
      </PaymentsSetup>
    );
  }

  switch (status) {
    case "taking-payments": {
      const intro =
        payments.payouts.length === 0
          ? "Card payments are on. You're ready for your first sale"
          : "Card payments are on";
      const payoutLine = destination
        ? payments.schedule
          ? `payouts go to ${destination} ${payments.schedule}.`
          : `payouts go to ${destination} when you start one in Stripe.`
        : null;
      return (
        <StatusCard tone="success" title="Taking payments" actions={openStripe}>
          {payoutLine ? `${intro}; ${payoutLine}` : `${intro}.`}
        </StatusCard>
      );
    }
    case "needs-details": {
      const isPayoutsPaused = !payments.canPayOut;
      return (
        <PaymentsSetup
          slug={slug}
          publishableKey={publishableKey}
          label="Finish setup"
          secondary={
            <ExternalLink href={stripeVerificationUrl}>
              Why Stripe asks
            </ExternalLink>
          }
          ariaLabel="Payments status"
          className="gap-4 p-5"
        >
          <StatusHeading
            tone={isPayoutsPaused ? "destructive" : "warning"}
            title={
              isPayoutsPaused
                ? "Payouts are paused"
                : "Stripe needs a few details"
            }
          />
          <StatusBody>
            {payments.dueReason ? `${payments.dueReason} ` : null}
            {isPayoutsPaused
              ? "Card payments still work and your balance is safe; it pays out once this is done."
              : "Card payments and payouts stay on while you finish."}
          </StatusBody>
          {payments.deadline && payments.daysLeft !== null ? (
            <Deadline
              deadline={payments.deadline}
              daysLeft={payments.daysLeft}
            />
          ) : null}
        </PaymentsSetup>
      );
    }
    case "payouts-paused":
      return (
        <StatusCard
          tone="destructive"
          title="Payouts are paused"
          actions={
            dashboardUrl ? (
              <ExternalAction href={dashboardUrl}>
                {payoutAccount?.hasFailed
                  ? "Update bank in Stripe"
                  : "Open Stripe dashboard"}
              </ExternalAction>
            ) : null
          }
        >
          {payoutAccount?.hasFailed
            ? `Stripe couldn't pay out to ${destination}. Card payments still work and your balance is safe; update the bank account in Stripe to get paid.`
            : "Card payments still work and your balance is safe. Stripe is holding payouts; open Stripe to see why."}
        </StatusCard>
      );
    case "disabled":
      return (
        <StatusCard
          tone="destructive"
          title="Card payments are off"
          actions={
            <>
              {dashboardUrl ? (
                <ExternalAction href={dashboardUrl}>
                  Open Stripe dashboard
                </ExternalAction>
              ) : null}
              <ExternalLink href={stripeSupportUrl}>
                Contact Stripe support
              </ExternalLink>
            </>
          }
        >
          {payments.dueReason
            ? `${payments.dueReason} `
            : "Stripe turned off card payments for this account. "}
          Buyers see your products but the Buy button says the store isn&apos;t
          taking orders.
        </StatusCard>
      );
    case "in-review":
      return (
        <StatusCard
          tone="neutral"
          title="Stripe is checking your details"
          actions={openStripe}
        >
          This usually takes a few minutes. The store takes orders as soon as
          Stripe is done.
        </StatusCard>
      );
  }
}

const toneDotClassName: Record<Tone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
  neutral: "bg-muted-foreground",
};

function StatusHeading({ tone, title }: { tone: Tone; title: string }) {
  return (
    <h2 className="flex items-center gap-2 text-[0.9375rem] leading-5.5 font-medium text-foreground">
      <span
        aria-hidden="true"
        className={cn("size-2 shrink-0 rounded-full", toneDotClassName[tone])}
      />
      {title}
    </h2>
  );
}

function StatusBody({ children }: { children: ReactNode }) {
  return (
    <div className="text-sm leading-5.5 text-soft-foreground">{children}</div>
  );
}

function StatusCard({
  tone,
  title,
  actions,
  children,
}: {
  tone: Tone;
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-label="Payments status"
      className={cn(cardClassName, "flex flex-col gap-4 p-5")}
    >
      <StatusHeading tone={tone} title={title} />
      <StatusBody>{children}</StatusBody>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </section>
  );
}

function Checklist({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((item) => (
        <li
          key={item}
          className="flex items-start gap-2.5 text-sm leading-5 text-foreground"
        >
          <span
            aria-hidden="true"
            className="mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground"
          />
          {item}
        </li>
      ))}
    </ul>
  );
}

function BenefitList({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((item) => (
        <li
          key={item}
          className="flex items-start gap-2.5 text-sm leading-5 text-foreground"
        >
          <CheckIcon
            aria-hidden="true"
            className="mt-px size-4.5 shrink-0 text-success"
          />
          {item}
        </li>
      ))}
    </ul>
  );
}

function Deadline({
  deadline,
  daysLeft,
}: {
  deadline: number;
  daysLeft: number;
}) {
  return (
    <p className="rounded-lg bg-secondary px-3 py-2.5 text-[0.8125rem] leading-5 text-muted-foreground">
      <span className="font-medium text-foreground">
        Due {dayFormatter.format(deadline)}
      </span>{" "}
      · {daysLeft === 1 ? "1 day" : `${daysLeft} days`} left. After that, card
      payments stop too.
    </p>
  );
}

function AsideSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-1.5 border-t border-border pt-4 text-[0.8125rem] leading-5 text-muted-foreground">
      <h2 className="font-medium text-foreground">{title}</h2>
      <p>{children}</p>
    </section>
  );
}

function getBalanceNotes(payments: StorePayments, currency: string) {
  const isHeld = !payments.canPayOut || payments.status === "payouts-paused";
  const hasNoPayouts = payments.payouts.length === 0;

  const available = isHeld
    ? "Held until payouts resume"
    : payments.available > 0
      ? "Ready to pay out"
      : hasNoPayouts
        ? "Nothing to pay out yet"
        : "Nothing to pay out";

  let next: { value: string; note: string };
  if (payments.status === "disabled") {
    next = { value: "—", note: "No payouts while payments are off" };
  } else if (isHeld) {
    next = { value: "Paused", note: "Resumes once this is fixed" };
  } else if (payments.onTheWay) {
    next = {
      value: dayFormatter.format(payments.onTheWay.arrivalDate),
      note: `${formatPrice(payments.onTheWay.amount, currency, "en")} on the way`,
    };
  } else if (!payments.schedule) {
    next = { value: "Manual", note: "You start each one in Stripe" };
  } else if (hasNoPayouts) {
    next = { value: "—", note: "After your first sale" };
  } else {
    next = { value: "—", note: `Stripe pays out ${payments.schedule}` };
  }

  return { available, next };
}

function BalanceCard({
  payments,
  currency,
}: {
  payments: StorePayments;
  currency: string;
}) {
  const notes = getBalanceNotes(payments, currency);
  const stats = [
    {
      label: "Available",
      value: formatPrice(payments.available, currency, "en"),
      note: notes.available,
    },
    {
      label: "Pending",
      value: formatPrice(payments.pending, currency, "en"),
      note: "From recent sales",
    },
    { label: "Next payout", ...notes.next },
  ];

  return (
    <section aria-label="Balance" className={cn(cardClassName, "p-5")}>
      <dl className="grid gap-4 sm:grid-cols-3 sm:gap-6">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col gap-1">
            <dt className="text-[0.8125rem] leading-5 text-muted-foreground">
              {stat.label}
            </dt>
            <dd className="text-2xl leading-8 font-medium tracking-[-0.02em] text-foreground tabular-nums">
              {stat.value}
            </dd>
            <dd className="text-xs leading-4 text-muted-foreground">
              {stat.note}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const payoutDotClassName: Record<string, string> = {
  pending: "bg-ring",
  in_transit: "bg-warning",
  paid: "bg-success",
  failed: "bg-destructive",
  canceled: "bg-destructive",
};

function hasArrivalDate(status: string) {
  return status !== "failed" && status !== "canceled";
}

function PayoutStatus({ status }: { status: string }) {
  return (
    <span className="inline-flex h-5.5 items-center gap-1.5 rounded-full px-2 text-xs leading-5 font-medium whitespace-nowrap text-soft-foreground ring-1 ring-border">
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          payoutDotClassName[status] ?? "bg-muted-foreground",
        )}
      />
      {getPayoutStatusLabel(status)}
    </span>
  );
}

function PayoutsCard({
  payments,
  currency,
}: {
  payments: StorePayments;
  currency: string;
}) {
  const { payoutAccount, schedule } = payments;
  const summary = [
    schedule
      ? schedule.charAt(0).toUpperCase() + schedule.slice(1)
      : "Manual payouts",
    payoutAccount ? `to ••••\u00a0${payoutAccount.last4}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section
      aria-labelledby="payouts-heading"
      className={cn(cardClassName, "flex flex-col overflow-clip")}
    >
      <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-5">
        <h2
          id="payouts-heading"
          className="text-[0.9375rem] leading-5.5 font-medium text-foreground"
        >
          Payouts
        </h2>
        <p className="text-xs leading-4 text-muted-foreground">{summary}</p>
      </div>
      {payments.payouts.length === 0 ? (
        <div className="mx-4 mb-4 flex flex-col items-center gap-1.5 rounded-lg border border-border px-6 py-6 text-center sm:mx-5 sm:mb-5">
          <p className="text-[0.8125rem] leading-5 font-medium text-foreground">
            No payouts yet
          </p>
          <p className="max-w-90 text-xs leading-5 text-muted-foreground">
            {schedule
              ? `After your first sale, Stripe pays out ${schedule}.`
              : "Payouts are manual: start one from your Stripe dashboard."}{" "}
            Each payout shows here with when it reaches your bank.
          </p>
        </div>
      ) : (
        <>
          <table className="hidden w-full text-sm leading-5 sm:table">
            <thead className="border-t border-border bg-background text-xs leading-4 text-muted-foreground">
              <tr>
                <th
                  scope="col"
                  className="w-35 py-2 ps-5 text-start font-normal"
                >
                  Amount
                </th>
                <th
                  scope="col"
                  className="w-35 py-2 ps-4 text-start font-normal"
                >
                  Status
                </th>
                <th scope="col" className="py-2 ps-4 text-start font-normal">
                  Arrives
                </th>
                <th scope="col" className="w-30 py-2 pe-5 text-end font-normal">
                  Bank
                </th>
              </tr>
            </thead>
            <tbody>
              {payments.payouts.map((payout) => (
                <tr key={payout.id} className="h-11 border-t border-border">
                  <td className="ps-5 font-medium text-foreground tabular-nums">
                    {formatPrice(payout.amount, currency, "en")}
                  </td>
                  <td className="ps-4">
                    <PayoutStatus status={payout.status} />
                  </td>
                  <td className="ps-4 text-soft-foreground">
                    {hasArrivalDate(payout.status)
                      ? dayFormatter.format(payout.arrivalDate)
                      : "—"}
                  </td>
                  <td className="pe-5 text-end font-mono text-[0.8125rem] text-muted-foreground">
                    {payout.destinationLast4
                      ? `••••\u00a0${payout.destinationLast4}`
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul aria-label="Payouts" className="flex flex-col sm:hidden">
            {payments.payouts.map((payout) => (
              <li
                key={payout.id}
                className="flex items-center justify-between gap-4 border-t border-border px-4 py-3"
              >
                <div className="flex flex-col gap-0.5">
                  <span className="text-[0.9375rem] leading-5.5 font-medium text-foreground tabular-nums">
                    {formatPrice(payout.amount, currency, "en")}
                  </span>
                  <span className="text-xs leading-4 text-muted-foreground">
                    {[
                      hasArrivalDate(payout.status)
                        ? dayFormatter.format(payout.arrivalDate)
                        : null,
                      payout.destinationLast4
                        ? `••••\u00a0${payout.destinationLast4}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
                <PayoutStatus status={payout.status} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
