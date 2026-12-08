interface RefundOrderTotals {
  subtotal: number;
  discountTotal: number;
  shippingTotal: number;
  taxTotal: number;
  total: number;
}

/** The amount to refund for items at their listed prices: less their share of the order's discount, which Stripe takes off the items and not shipping, plus their share of tax added on top of the prices. */
export function getItemsRefundAmount(
  itemsTotal: number,
  order: RefundOrderTotals,
) {
  const discount =
    order.discountTotal > 0 && order.subtotal > 0
      ? Math.round((itemsTotal * order.discountTotal) / order.subtotal)
      : 0;
  const amount = itemsTotal - discount;
  const taxedTotal = order.subtotal - order.discountTotal + order.shippingTotal;
  const taxAdded = Math.min(order.taxTotal, order.total - taxedTotal);
  if (taxAdded <= 0 || taxedTotal <= 0) return amount;
  return amount + Math.round((amount * taxAdded) / taxedTotal);
}
