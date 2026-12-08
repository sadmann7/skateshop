/** The amount to refund for items at their listed prices, less their share of the order's discount, since Stripe takes a code off the items and not shipping. */
export function getItemsRefundAmount(
  itemsTotal: number,
  order: { subtotal: number; discountTotal: number },
) {
  if (order.discountTotal <= 0 || order.subtotal <= 0) return itemsTotal;
  return (
    itemsTotal - Math.round((itemsTotal * order.discountTotal) / order.subtotal)
  );
}
