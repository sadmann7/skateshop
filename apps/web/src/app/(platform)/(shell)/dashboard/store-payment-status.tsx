import { cn } from "@skateshop/ui/lib/utils";

import type { PaymentsStatus } from "@/lib/payments";

import { getStorePaymentsStatus } from "@/lib/stripe-payments";

interface StorePaymentStatusProps {
  stripeAccountId: string | null;
  currency: string;
  canAcceptPayments: boolean;
}

type Tone = "success" | "warning" | "danger" | "muted";

const statusLabels: Record<PaymentsStatus, { label: string; tone: Tone }> = {
  "taking-payments": { label: "Taking payments", tone: "success" },
  "needs-details": { label: "Needs details", tone: "warning" },
  "payouts-paused": { label: "Payouts paused", tone: "warning" },
  "in-review": { label: "In review", tone: "muted" },
  "not-started": { label: "Payments not set up", tone: "warning" },
  disabled: { label: "Payments disabled", tone: "danger" },
};

const dotClassNames: Record<Tone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
  muted: "bg-muted-foreground",
};

export function PaymentStatusPill({
  label,
  tone,
}: {
  label: string;
  tone: Tone;
}) {
  return (
    <span className="inline-flex h-5.5 w-max items-center gap-1.5 rounded-full px-2 text-xs leading-4 font-medium whitespace-nowrap text-soft-foreground ring-1 ring-border ring-inset">
      <span
        aria-hidden="true"
        className={cn("size-1.5 rounded-full", dotClassNames[tone])}
      />
      {label}
    </span>
  );
}

export function StoredPaymentStatus({
  canAcceptPayments,
}: Pick<StorePaymentStatusProps, "canAcceptPayments">) {
  return canAcceptPayments ? (
    <PaymentStatusPill label="Taking payments" tone="success" />
  ) : (
    <PaymentStatusPill label="Payments not set up" tone="warning" />
  );
}

export async function StorePaymentStatus({
  stripeAccountId,
  currency,
  canAcceptPayments,
}: StorePaymentStatusProps) {
  if (!stripeAccountId) {
    return <PaymentStatusPill label="Payments not set up" tone="warning" />;
  }
  const status = await getStorePaymentsStatus(stripeAccountId, currency).catch(
    () => null,
  );
  if (!status) {
    return <StoredPaymentStatus canAcceptPayments={canAcceptPayments} />;
  }
  return <PaymentStatusPill {...statusLabels[status]} />;
}
