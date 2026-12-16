interface RefundOrderTotals {
  subtotal: number;
  discountTotal: number;
  giftCardTotal: number;
  shippingTotal: number;
  taxTotal: number;
  total: number;
}

/** The amount to refund for items at their listed prices: less their share of the order's discount and gift card, which Stripe takes off the items and not shipping, plus their share of tax added on top of the prices. */
export function getItemsRefundAmount(
  itemsTotal: number,
  order: RefundOrderTotals,
) {
  const itemsDiscount = order.discountTotal + order.giftCardTotal;
  const discount =
    itemsDiscount > 0 && order.subtotal > 0
      ? Math.round((itemsTotal * itemsDiscount) / order.subtotal)
      : 0;
  const amount = itemsTotal - discount;
  const taxedTotal = order.subtotal - itemsDiscount + order.shippingTotal;
  const taxAdded = Math.min(order.taxTotal, order.total - taxedTotal);
  if (taxAdded <= 0 || taxedTotal <= 0) return amount;
  return amount + Math.round((amount * taxAdded) / taxedTotal);
}
