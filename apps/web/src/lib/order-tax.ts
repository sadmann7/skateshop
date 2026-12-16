import {
  type OrderTaxLookup,
  syncOrderTaxRecord,
} from "@skateshop/db/checkout";

import { getDb } from "@/lib/db";
import { getTaxReversal } from "@/lib/gift-card-tax";
import { getStripe } from "@/lib/stripe";

/** Records a paid order's tax with Stripe Tax when it was worked out before checkout, and reverses what its refunds and cancel took back. */
export async function syncOrderTax(
  scope: { stripeAccountId: string } | { storeId: string },
  lookup: OrderTaxLookup,
) {
  await syncOrderTaxRecord(await getDb(), scope, lookup, async (order) => {
    if (!order.calculationId || !order.paidAt) return null;
    const stripe = getStripe();
    const stripeAccount = order.stripeAccountId;

    let { transactionId } = order;
    if (!transactionId) {
      const transaction = await stripe.tax.transactions.createFromCalculation(
        {
          calculation: order.calculationId,
          reference: order.id,
          metadata: { orderId: order.id },
        },
        { stripeAccount, idempotencyKey: `tax-transaction-${order.id}` },
      );
      transactionId = transaction.id;
    }

    const reversal = getTaxReversal(order);
    if (reversal) {
      const reference = `${order.id}-reversal-${order.reversedAmount}-${reversal.target}`;
      await stripe.tax.transactions.createReversal(
        {
          mode: reversal.mode,
          original_transaction: transactionId,
          reference,
          ...(reversal.mode === "partial"
            ? { flat_amount: -reversal.amount }
            : {}),
          metadata: { orderId: order.id },
        },
        { stripeAccount, idempotencyKey: `tax-${reference}` },
      );
    }
    return {
      transactionId,
      reversedAmount: reversal?.target ?? order.reversedAmount,
    };
  });
}
