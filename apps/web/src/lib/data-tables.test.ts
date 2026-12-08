import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  customersTableConfig,
  getCustomersListOptions,
} from "../app/(platform)/dashboard/[slug]/customers/customers-table-config.ts";
import {
  getOrdersListOptions,
  ordersTableConfig,
} from "../app/(platform)/dashboard/[slug]/orders/orders-table-config.ts";
import {
  getProductsListOptions,
  productsTableConfig,
} from "../app/(platform)/dashboard/[slug]/products/products-table-config.ts";

describe("products table search params", () => {
  test("reads sorting, the name search and known statuses", () => {
    const query = productsTableConfig.parse(
      "?page=2&perPage=20&sort=price.desc&name=deck&status=active,draft,bogus",
    );
    assert.deepEqual(getProductsListOptions(query, "en"), {
      locale: "en",
      page: 2,
      perPage: 20,
      sorting: [{ id: "price", desc: true }],
      name: "deck",
      statuses: ["active", "draft"],
    });
  });

  test("falls back to the newest first and drops unknown sorts", () => {
    const query = productsTableConfig.parse("?sort=secret.asc&page=-3");
    const options = getProductsListOptions(query, "es");
    assert.equal(options.page, 1);
    assert.deepEqual(options.sorting, [{ id: "updatedAt", desc: true }]);
  });
});

describe("orders table search params", () => {
  test("reads the search, statuses and a date range as whole UTC days", () => {
    const query = ordersTableConfig.parse(
      "?search=%23ab12&status=paid,refunded&date=2026-12-01,2026-12-03&sort=total.asc",
    );
    assert.deepEqual(getOrdersListOptions(query), {
      page: 1,
      perPage: 20,
      sorting: [{ id: "total", desc: false }],
      query: "#ab12",
      timeZone: "UTC",
      statuses: ["paid", "refunded"],
      from: new Date("2026-12-01T00:00:00Z"),
      to: new Date("2026-12-04T00:00:00Z"),
    });
  });

  test("reads one date as that whole day", () => {
    const query = ordersTableConfig.parse("?date=2026-12-05");
    const options = getOrdersListOptions(query);
    assert.deepEqual(
      [options.from, options.to],
      [new Date("2026-12-05T00:00:00Z"), new Date("2026-12-06T00:00:00Z")],
    );
  });

  test("reads dates as whole days in the seller's time zone", () => {
    const query = ordersTableConfig.parse("?date=2026-12-03,2026-12-04");
    const options = getOrdersListOptions(query, "America/New_York");
    assert.deepEqual(
      [options.from, options.to],
      [new Date("2026-12-03T05:00:00Z"), new Date("2026-12-05T05:00:00Z")],
    );
  });

  test("keeps a day whole across a daylight saving change", () => {
    const query = ordersTableConfig.parse("?date=2026-03-08");
    const options = getOrdersListOptions(query, "America/New_York");
    assert.deepEqual(
      [options.from, options.to],
      [new Date("2026-03-08T05:00:00Z"), new Date("2026-03-09T04:00:00Z")],
    );
  });

  test("starts a day that skips midnight at its first real hour", () => {
    const query = ordersTableConfig.parse("?date=2026-09-06");
    const options = getOrdersListOptions(query, "America/Santiago");
    assert.deepEqual(
      [options.from, options.to],
      [new Date("2026-09-06T04:00:00Z"), new Date("2026-09-07T03:00:00Z")],
    );
  });

  test("ignores dates outside the calendar's years", () => {
    const query = ordersTableConfig.parse("?date=8640000000000000");
    const options = getOrdersListOptions(query, "America/New_York");
    assert.equal(options.from, undefined);
    assert.equal(options.to, undefined);
  });

  test("ignores sorting by the order number", () => {
    const query = ordersTableConfig.parse("?sort=number.asc");
    assert.deepEqual(getOrdersListOptions(query).sorting, [
      { id: "date", desc: true },
    ]);
  });
});

describe("customers table search params", () => {
  test("reads the search, valid countries and a last order range", () => {
    const query = customersTableConfig.parse(
      "?search=mia&country=us,ca,bogus&lastOrder=2026-12-01,2026-12-03&sort=spent.desc",
    );
    assert.deepEqual(getCustomersListOptions(query), {
      page: 1,
      perPage: 20,
      sorting: [{ id: "spent", desc: true }],
      query: "mia",
      countries: ["US", "CA"],
      from: new Date("2026-12-01T00:00:00Z"),
      to: new Date("2026-12-04T00:00:00Z"),
    });
  });

  test("defaults to the most recent buyers first", () => {
    const query = customersTableConfig.parse("?sort=email.asc");
    assert.deepEqual(getCustomersListOptions(query).sorting, [
      { id: "lastOrder", desc: true },
    ]);
  });
});
