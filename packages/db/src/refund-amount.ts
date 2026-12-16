interface RefundOrderTotals {
  subtotal: number;
  discountTotal: number;
  giftCardTotal: number;
  isTaxedBeforeGiftCard?: boolean;
  shippingTotal: number;
  taxTotal: number;
  total: number;
}

/** The amount to refund for items at their listed prices: less their share of the order's discount and gift card, which Stripe takes off the items and not shipping, plus their share of tax added on top of the prices. */
export function getItemsRefundAmount(
  itemsTotal: number,
  order: RefundOrderTotals,
) {
  if (order.isTaxedBeforeGiftCard) {
    return getItemsRefundAmountTaxedFirst(itemsTotal, order);
  }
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

// Tax here was worked out on the full prices, and the gift card paid toward the items and their tax.
function getItemsRefundAmountTaxedFirst(
  itemsTotal: number,
  order: RefundOrderTotals,
) {
  const taxedTotal = order.subtotal + order.shippingTotal;
  const taxAdded = Math.min(
    order.taxTotal,
    order.total + order.giftCardTotal + order.discountTotal - taxedTotal,
  );
  const share = (amount: number) =>
    taxAdded > 0 && taxedTotal > 0
      ? Math.round((amount * taxAdded) / taxedTotal)
      : 0;
  const gross = itemsTotal + share(itemsTotal);
  const cardBase = order.subtotal + share(order.subtotal);
  const card =
    order.giftCardTotal > 0 && cardBase > 0
      ? Math.round((gross * Math.min(order.giftCardTotal, cardBase)) / cardBase)
      : 0;
  return gross - card;
}
