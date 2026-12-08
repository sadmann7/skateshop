import type { OrderRefundItem } from "@skateshop/db/schema";

export const maxRefundReasonLength = 500;

/** The amount to ask Stripe for: the refund's share of the charge, or nothing to refund the rest when it covers what's left of the order. */
export function getStripeRefundAmount({
  refundAmount,
  orderTotal,
  orderRefundedAmount,
  chargeAmount,
  chargeAmountRefunded,
}: {
  refundAmount: number;
  orderTotal: number;
  orderRefundedAmount: number;
  chargeAmount: number;
  chargeAmountRefunded: number;
}) {
  if (refundAmount >= orderTotal - orderRefundedAmount) return undefined;
  const share = Math.round((chargeAmount * refundAmount) / orderTotal);
  return Math.max(1, Math.min(share, chargeAmount - chargeAmountRefunded));
}

const declinedErrorTypes = new Set([
  "StripeCardError",
  "StripeInvalidRequestError",
  "StripePermissionError",
]);

/** Whether Stripe answered and refused the refund, as opposed to an error that leaves it unknown whether the refund was made. */
export function isDeclinedStripeError(error: unknown) {
  return (
    error instanceof Error &&
    "type" in error &&
    typeof error.type === "string" &&
    declinedErrorTypes.has(error.type)
  );
}

const unsentRefundExpiryMs = 5 * 60 * 1000;

/** Whether a dashboard refund Stripe hasn't confirmed is old enough that its request has surely ended. */
export function isUnsentRefundExpired(
  refund: { createdAt: Date; stripeRefundId?: string | null },
  now = new Date(),
) {
  return (
    !refund.stripeRefundId &&
    now.getTime() - refund.createdAt.getTime() >= unsentRefundExpiryMs
  );
}

/** Sorts dashboard refunds that may not have reached Stripe into ones Stripe has, and ones old enough that their request has surely ended without it. */
export function reconcileUnsentRefunds(
  unsent: { id: string; createdAt: Date }[],
  stripeRefunds: { id: string; orderRefundId: string | null }[],
  now = new Date(),
) {
  const byRequest = new Map(
    stripeRefunds.flatMap((refund) =>
      refund.orderRefundId ? [[refund.orderRefundId, refund.id] as const] : [],
    ),
  );
  const found: { id: string; stripeRefundId: string }[] = [];
  const missing: string[] = [];
  for (const refund of unsent) {
    const stripeRefundId = byRequest.get(refund.id);
    if (stripeRefundId) {
      found.push({ id: refund.id, stripeRefundId });
    } else if (isUnsentRefundExpired(refund, now)) {
      missing.push(refund.id);
    }
  }
  return { found, missing };
}

export function getRefundItems(formData: FormData): OrderRefundItem[] {
  const items: OrderRefundItem[] = [];
  for (const [name, value] of formData) {
    if (!name.startsWith("quantity:") || typeof value !== "string") continue;
    const quantity = Number(value);
    if (value === "" || quantity === 0) continue;
    items.push({ orderItemId: name.slice("quantity:".length), quantity });
  }
  return items;
}
