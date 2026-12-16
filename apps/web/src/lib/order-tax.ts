import {
  type OrderTaxLookup,
  syncOrderTaxRecord,
} from "@skateshop/db/checkout";

import { getDb } from "@/lib/db";
import { getTaxReversal } from "@/lib/gift-card-tax";
import { getStripe } from "@/lib/stripe";

// Each call runs while the order's row is locked, so it can't wait on Stripe for long.
const stripeTaxTimeout = 10_000;

/** Records a paid order's tax with Stripe Tax when it was worked out before checkout, and reverses what its refunds and cancel took back. */
export async function syncOrderTax(
  scope: { stripeAccountId: string } | { storeId: string },
  lookup: OrderTaxLookup,
) {
  const db = await getDb();
  const stripe = getStripe();

  await syncOrderTaxRecord(db, scope, lookup, async (order) => {
    if (!order.calculationId || !order.paidAt || order.transactionId) {
      return null;
    }
    const transaction = await stripe.tax.transactions.createFromCalculation(
      {
        calculation: order.calculationId,
        reference: order.id,
        metadata: { orderId: order.id },
      },
      {
        stripeAccount: order.stripeAccountId,
        idempotencyKey: `tax-transaction-${order.id}`,
        timeout: stripeTaxTimeout,
      },
    );
    return {
      transactionId: transaction.id,
      reversedAmount: order.reversedAmount,
    };
  });

  await syncOrderTaxRecord(db, scope, lookup, async (order) => {
    const reversal = getTaxReversal(order);
    if (!order.transactionId || !reversal) return null;
    const reference = `${order.id}-reversal-${order.reversedAmount}-${reversal.target}`;
    await stripe.tax.transactions.createReversal(
      {
        mode: reversal.mode,
        original_transaction: order.transactionId,
        reference,
        ...(reversal.mode === "partial"
          ? { flat_amount: -reversal.amount }
          : {}),
        metadata: { orderId: order.id },
      },
      {
        stripeAccount: order.stripeAccountId,
        idempotencyKey: `tax-${reference}`,
        timeout: stripeTaxTimeout,
      },
    );
    return {
      transactionId: order.transactionId,
      reversedAmount: reversal.target,
    };
  });
}
