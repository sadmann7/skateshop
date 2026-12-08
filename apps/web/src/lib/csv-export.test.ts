import type { StoreOrderExport } from "@skateshop/db/exports";

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  formatCsvAmount,
  formatCsvDate,
  getCsvFilename,
  getCustomerExportRow,
  getOrderExportHeader,
  getOrderExportRows,
} from "./csv-export.ts";

const order: StoreOrderExport = {
  id: "0f1e2d3c-0000-4000-8000-000000000000",
  status: "paid",
  email: "ana@example.com",
  currency: "usd",
  subtotal: 3000,
  discountCode: "SAVE5",
  discountTotal: 500,
  shippingTotal: 700,
  shippingRateName: "Standard",
  taxTotal: 120,
  total: 3320,
  refundedAmount: 1000,
  shippingAddress: {
    name: "Ana Diaz",
    line1: "1 Main St",
    city: "Portland",
    state: "OR",
    postalCode: "97201",
    country: "us",
  },
  trackingNumber: null,
  paidAt: new Date("2026-12-08T16:41:00Z"),
  createdAt: new Date("2026-12-08T16:40:00Z"),
  items: [
    {
      orderId: "0f1e2d3c-0000-4000-8000-000000000000",
      productName: "Deck",
      variantName: "8.25",
      sku: "DECK-825",
      unitPrice: 1000,
      quantity: 2,
      refundedQuantity: 1,
    },
    {
      orderId: "0f1e2d3c-0000-4000-8000-000000000000",
      productName: "Wax",
      variantName: "Default",
      sku: null,
      unitPrice: 1000,
      quantity: 1,
      refundedQuantity: 0,
    },
  ],
};

function byHeader(header: string[], row: unknown[]) {
  return Object.fromEntries(header.map((name, index) => [name, row[index]]));
}

describe("formatCsvAmount", () => {
  test("writes minor units in the currency's main unit", () => {
    assert.equal(formatCsvAmount(2499, "usd"), "24.99");
    assert.equal(formatCsvAmount(0, "eur"), "0.00");
    assert.equal(formatCsvAmount(2499, "jpy"), "2499");
  });
});

describe("formatCsvDate", () => {
  test("writes the date and time in the owner's time zone", () => {
    const date = new Date("2026-12-08T02:05:00Z");
    assert.equal(formatCsvDate(date, "UTC"), "2026-12-08 02:05");
    assert.equal(
      formatCsvDate(date, "America/Los_Angeles"),
      "2026-12-07 18:05",
    );
  });
});

describe("getOrderExportRows", () => {
  test("writes one row per order with its amounts and address", () => {
    const header = getOrderExportHeader("orders");
    const rows = getOrderExportRows(order, "orders", "UTC");
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.length, header.length);
    assert.deepEqual(byHeader(header, rows[0] ?? []), {
      Order: "#0F1E2D3C",
      Date: "2026-12-08 16:41",
      Status: "Paid",
      Email: "ana@example.com",
      "Customer name": "Ana Diaz",
      Currency: "USD",
      Items: 3,
      Subtotal: "30.00",
      "Discount code": "SAVE5",
      Discount: "5.00",
      Shipping: "7.00",
      Tax: "1.20",
      Total: "33.20",
      Refunded: "10.00",
      Net: "23.20",
      "Shipping method": "Standard",
      "Address line 1": "1 Main St",
      "Address line 2": undefined,
      City: "Portland",
      State: "OR",
      "Postal code": "97201",
      Country: "US",
      "Tracking number": null,
    });
  });

  test("writes one row per line item with the order's amounts on its first line only", () => {
    const header = getOrderExportHeader("items");
    const rows = getOrderExportRows(order, "items", "UTC").map((row) =>
      byHeader(header, row),
    );
    assert.equal(rows.length, 2);
    assert.deepEqual(
      rows.map((row) => [
        row.Product,
        row.Variant,
        row.SKU,
        row.Quantity,
        row["Unit price"],
        row["Line total"],
        row["Refunded quantity"],
        row.Total,
        row.Refunded,
      ]),
      [
        ["Deck", "8.25", "DECK-825", 2, "10.00", "20.00", 1, "33.20", "10.00"],
        ["Wax", null, null, 1, "10.00", "10.00", 0, null, null],
      ],
    );
    assert.equal(rows[1]?.Order, "#0F1E2D3C");
  });

  test("keeps an order without line items as one row", () => {
    const rows = getOrderExportRows({ ...order, items: [] }, "items", "UTC");
    assert.equal(rows.length, 1);
  });
});

describe("getCustomerExportRow", () => {
  test("writes the customer's totals in the store currency", () => {
    assert.deepEqual(
      getCustomerExportRow(
        {
          email: "kim@example.com",
          name: null,
          country: "US",
          orderCount: 2,
          totalSpent: 4500,
          firstOrderAt: new Date("2026-11-01T10:00:00Z"),
          lastOrderAt: new Date("2026-12-01T10:00:00Z"),
        },
        "usd",
        "UTC",
      ),
      [
        "kim@example.com",
        null,
        "US",
        2,
        "USD",
        "45.00",
        "2026-11-01 10:00",
        "2026-12-01 10:00",
      ],
    );
  });
});

describe("getCsvFilename", () => {
  const now = new Date("2026-12-08T16:41:00Z");

  test("names the file after the filtered dates in the owner's time zone", () => {
    const zone = "America/New_York";
    assert.equal(
      getCsvFilename("kickflip", "orders", now, zone, {
        from: new Date("2026-11-01T04:00:00Z"),
        to: new Date("2026-12-01T05:00:00Z"),
      }),
      "kickflip-orders-2026-11.csv",
    );
    assert.equal(
      getCsvFilename("kickflip", "orders", now, zone, {
        from: new Date("2026-11-03T05:00:00Z"),
        to: new Date("2026-11-10T05:00:00Z"),
      }),
      "kickflip-orders-2026-11-03-to-2026-11-09.csv",
    );
    assert.equal(
      getCsvFilename("kickflip", "customers", now, zone, {
        from: new Date("2026-11-03T05:00:00Z"),
        to: new Date("2026-11-04T05:00:00Z"),
      }),
      "kickflip-customers-2026-11-03.csv",
    );
  });

  test("uses the export date without a date filter", () => {
    assert.equal(
      getCsvFilename("kickflip", "orders", now, "UTC", {}),
      "kickflip-orders-2026-12-08.csv",
    );
  });
});
