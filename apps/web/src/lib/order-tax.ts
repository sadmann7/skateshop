import {
  findOrderTax,
  type OrderTaxLookup,
  setOrderTaxReversed,
  setOrderTaxTransaction,
} from "@skateshop/db/checkout";

import { getDb } from "@/lib/db";
import { getTaxReversal } from "@/lib/gift-card-tax";
import { getStripe } from "@/lib/stripe";

/** Records a paid order's tax with Stripe Tax when it was worked out before checkout, and reverses what its refunds and cancel took back. */
export async function syncOrderTax(
  scope: { stripeAccountId: string } | { storeId: string },
  lookup: OrderTaxLookup,
) {
  const db = await getDb();
  const order = await findOrderTax(db, scope, lookup);
  if (!order?.calculationId || !order.paidAt) return;

  const stripe = getStripe();
  const { stripeAccountId: stripeAccount } = order;
  let transactionId = order.transactionId;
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
    await setOrderTaxTransaction(db, order.id, transactionId);
  }

  const reversal = getTaxReversal(order);
  if (!reversal) return;
  const reference = `${order.id}-reversal-${reversal.target}`;
  await stripe.tax.transactions.createReversal(
    {
      mode: reversal.mode,
      original_transaction: transactionId,
      reference,
      ...(reversal.mode === "partial" ? { flat_amount: -reversal.amount } : {}),
      metadata: { orderId: order.id },
    },
    { stripeAccount, idempotencyKey: `tax-${reference}` },
  );
  await setOrderTaxReversed(db, order.id, {
    from: order.reversedAmount,
    to: reversal.target,
  });
}
