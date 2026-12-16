import type {
  StoreCustomerExport,
  StoreOrderExport,
  StoreProductExport,
} from "@skateshop/db/exports";

import type { CsvValue } from "./csv.ts";

import { formatOrderNumber, getOrderStatusLabel } from "./orders.ts";
import { getCurrencyDigits } from "./product-form.ts";
import { getCalendarRange } from "./sales-range.ts";

export type OrderExportRows = "orders" | "items";

/** Writes an amount in minor units as a plain decimal in the currency's main unit, such as "24.99". */
export function formatCsvAmount(amount: number, currency: string) {
  const digits = getCurrencyDigits(currency);
  return (amount / 10 ** digits).toFixed(digits);
}

/** Writes a date as "2026-12-08 16:41" in the owner's time zone. */
export function formatCsvDate(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}

export function getCsvFilename(
  slug: string,
  name: string,
  now: Date,
  timeZone: string,
  dates?: { from?: Date; to?: Date },
) {
  return `${slug}-${name}-${getCsvDateLabel(now, timeZone, dates)}.csv`;
}

function getCsvDateLabel(
  now: Date,
  timeZone: string,
  dates?: { from?: Date; to?: Date },
) {
  if (!dates?.from || !dates.to)
    return formatCsvDate(now, timeZone).slice(0, 10);
  const { firstDay, lastDay, isWholeMonth } = getCalendarRange(
    dates.from,
    dates.to,
    timeZone,
  );
  if (isWholeMonth) return firstDay.slice(0, 7);
  return firstDay === lastDay ? firstDay : `${firstDay}-to-${lastDay}`;
}

const orderColumns = [
  "Order",
  "Date",
  "Status",
  "Email",
  "Customer name",
  "Currency",
];

const amountColumns = [
  "Subtotal",
  "Discount code",
  "Discount",
  "Gift card",
  "Shipping",
  "Tax",
  "Total",
  "Refunded",
];

const addressColumns = [
  "Shipping method",
  "Address line 1",
  "Address line 2",
  "City",
  "State",
  "Postal code",
  "Country",
  "Tracking number",
];

const itemColumns = [
  "Product",
  "Variant",
  "SKU",
  "Quantity",
  "Unit price",
  "Line total",
  "Refunded quantity",
];

export function getOrderExportHeader(rows: OrderExportRows) {
  return rows === "items"
    ? [...orderColumns, ...itemColumns, ...amountColumns, ...addressColumns]
    : [...orderColumns, "Items", ...amountColumns, "Net", ...addressColumns];
}

/** Turns an order into one CSV row, or one per line item with the order's amounts on its first line only, so column sums match the orders. */
export function getOrderExportRows(
  order: StoreOrderExport,
  rows: OrderExportRows,
  timeZone: string,
): CsvValue[][] {
  const amount = (value: number) => formatCsvAmount(value, order.currency);
  const address = order.shippingAddress;
  const orderValues = [
    formatOrderNumber(order.id),
    formatCsvDate(order.paidAt ?? order.createdAt, timeZone),
    getOrderStatusLabel(order.status),
    order.email,
    address?.name,
    order.currency.toUpperCase(),
  ];
  const amountValues = [
    amount(order.subtotal),
    order.discountCode,
    amount(order.discountTotal),
    amount(order.giftCardTotal),
    amount(order.shippingTotal),
    amount(order.taxTotal),
    amount(order.total),
    amount(order.refundedAmount),
  ];
  const addressValues = [
    order.shippingRateName,
    address?.line1,
    address?.line2,
    address?.city,
    address?.state,
    address?.postalCode,
    address?.country.toUpperCase(),
    order.trackingNumber,
  ];

  if (rows === "orders") {
    const quantity = order.items.reduce((sum, item) => sum + item.quantity, 0);
    return [
      [
        ...orderValues,
        quantity,
        ...amountValues,
        amount(order.total - order.refundedAmount),
        ...addressValues,
      ],
    ];
  }

  const items = order.items.length > 0 ? order.items : [undefined];
  return items.map((item, index) => [
    ...orderValues,
    item?.productName,
    item && item.variantName !== "Default" ? item.variantName : null,
    item?.sku,
    item?.quantity,
    item ? amount(item.unitPrice) : null,
    item ? amount(item.unitPrice * item.quantity) : null,
    item?.refundedQuantity,
    ...(index === 0 ? amountValues : amountValues.map(() => null)),
    ...addressValues,
  ]);
}

export const customerExportHeader = [
  "Email",
  "Name",
  "Country",
  "Orders",
  "Currency",
  "Total spent",
  "First order",
  "Last order",
];

export function getCustomerExportRow(
  customer: StoreCustomerExport,
  currency: string,
  timeZone: string,
): CsvValue[] {
  return [
    customer.email,
    customer.name,
    customer.country,
    customer.orderCount,
    currency.toUpperCase(),
    formatCsvAmount(customer.totalSpent, currency),
    formatCsvDate(customer.firstOrderAt, timeZone),
    formatCsvDate(customer.lastOrderAt, timeZone),
  ];
}

export const productExportHeader = [
  "Handle",
  "Title",
  "Body (HTML)",
  "Option1 Name",
  "Option1 Value",
  "Option2 Name",
  "Option2 Value",
  "Option3 Name",
  "Option3 Value",
  "Variant Name",
  "Variant SKU",
  "Variant Inventory Qty",
  "Exported Inventory Qty",
  "Variant Price",
  "Image Src",
  "Status",
];

const htmlEntities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
};

/** Writes a plain-text description as HTML that the product import reads back unchanged, with a leading formula character written as an entity. */
export function textToHtml(text: string) {
  return text
    .replaceAll(/[&<>]/g, (char) => htmlEntities[char] ?? char)
    .replaceAll(/\r?\n/g, "<br>")
    .replace(/^[=+\-@]/, (char) => `&#${char.codePointAt(0)};`);
}

/** Turns a product into one CSV row per variant in Shopify's layout, with the product's fields on its first row and extra images on rows of their own. */
export function getProductExportRows(
  product: StoreProductExport,
  currency: string,
  origin: string,
): CsvValue[][] {
  const images = product.images.flatMap((url) => {
    const link = URL.parse(url, origin);
    return link?.protocol === "https:" ? [link.href] : [];
  });
  const variantRows = product.variants.map((variant, index) => {
    const options = [0, 1, 2].flatMap((optionIndex) => {
      const name = product.options[optionIndex];
      return name
        ? [index === 0 ? name : null, variant.values[optionIndex]]
        : [null, null];
    });
    return [
      product.slug,
      index === 0 ? product.name : null,
      index === 0 && product.description
        ? textToHtml(product.description)
        : null,
      ...options,
      product.options.length === 0 ? variant.name : null,
      variant.sku,
      variant.inventory,
      variant.inventory,
      formatCsvAmount(variant.price, currency),
      images[index],
      index === 0 ? product.status : null,
    ];
  });
  const imageRows = images
    .slice(variantRows.length)
    .map((url) => [
      product.slug,
      ...productExportHeader.slice(1, -2).map(() => null),
      url,
      null,
    ]);
  return [...variantRows, ...imageRows];
}
