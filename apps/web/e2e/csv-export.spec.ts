import { expect, type Page, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  insertOrderForVariant,
  insertPaidOrders,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "e2e-csv-export";

test.afterAll(async () => {
  await removeStore(slug);
});

async function download(page: Page, open: () => Promise<void>) {
  const [file] = await Promise.all([page.waitForEvent("download"), open()]);
  const text = await readFile(await file.path(), "utf8");
  return {
    filename: file.suggestedFilename(),
    rows: text
      .replace(/^﻿/, "")
      .trimEnd()
      .split("\r\n")
      .map((line) => line.split(",")),
  };
}

async function search(page: Page, placeholder: string, query: string) {
  await page.getByPlaceholder(placeholder).fill(query);
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("search") === query,
  );
}

test("exports the filtered orders and customers as CSV", async ({ page }) => {
  test.setTimeout(120_000);
  const ownerId = await getOwnerId();
  const { storeId, productId } = await createStoreWithProduct(slug, ownerId, [
    "en",
  ]);
  await insertOrderForVariant(storeId, productId, "Original");
  await insertOrderForVariant(storeId, productId, "Coconut");
  await insertPaidOrders(storeId, "acct_e2e", [new Date()]);

  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}/orders`));
  await search(page, "Search order or email...", "e2e-options");

  const items = await download(page, async () => {
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await page.getByRole("menuitem", { name: "One row per line item" }).click();
  });
  expect(items.filename).toMatch(
    new RegExp(`^${slug}-order-items-\\d{4}-\\d{2}-\\d{2}\\.csv$`),
  );
  const [header, ...lines] = items.rows;
  const column = (name: string) => header?.indexOf(name) ?? -1;
  expect(lines).toHaveLength(2);
  expect(
    lines
      .map((line) => line[column("Variant")] ?? "")
      .sort((a, b) => a.localeCompare(b)),
  ).toEqual(["Coconut", "Original"]);
  expect(lines.map((line) => line[column("Email")])).toEqual([
    "e2e-options@example.com",
    "e2e-options@example.com",
  ]);
  expect(lines.map((line) => line[column("Unit price")])).toEqual([
    "8.00",
    "8.00",
  ]);

  const orders = await download(page, async () => {
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await page.getByRole("menuitem", { name: "One row per order" }).click();
  });
  expect(orders.rows).toHaveLength(3);

  await page.goto(getPlatformUrl(`/dashboard/${slug}/customers`));
  await search(page, "Search name or email...", "e2e-orders");
  const customers = await download(page, () =>
    page.getByRole("button", { name: "Export", exact: true }).click(),
  );
  expect(customers.rows).toEqual([
    [
      "Email",
      "Name",
      "Country",
      "Orders",
      "Currency",
      "Total spent",
      "First order",
      "Last order",
    ],
    [
      "e2e-orders@example.com",
      "",
      "",
      "1",
      "USD",
      "25.00",
      expect.stringMatching(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/),
      expect.stringMatching(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/),
    ],
  ]);
});
