import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

import {
  addStoreProduct,
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  getStoreVariants,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "e2e-product-export";

test.afterAll(async () => {
  await removeStore(slug);
});

test("exports the filtered products as a CSV that imports back with nothing new or changed", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const ownerId = await getOwnerId();
  const { storeId } = await createStoreWithProduct(slug, ownerId, ["en"]);
  await addStoreProduct(storeId, {
    status: "active",
    locale: "en",
    name: "Street Wheels",
    description: "Hard urethane & a round lip.\nFor parks and ledges.",
    slug: "street-wheels",
    options: [{ name: "Size", values: [{ value: "52mm" }, { value: "54mm" }] }],
    variants: [
      {
        name: "52mm",
        sku: "WHL-52",
        price: 3400,
        inventory: 10,
        optionValues: [0],
      },
      {
        name: "54mm",
        sku: "WHL-54",
        price: 3600,
        inventory: 4,
        optionValues: [1],
      },
    ],
  });
  const before = await getStoreVariants(storeId);

  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}/products`));
  await page.getByPlaceholder("Search products...").fill("wheels");
  await expect(page.getByRole("link", { name: "Curb Wax" })).toBeHidden();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export", exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    new RegExp(`^${slug}-products-\\d{4}-\\d{2}-\\d{2}\\.csv$`),
  );
  const file = await readFile(await download.path());
  expect(file.toString("utf8").split("\r\n")).toEqual([
    "﻿Handle,Title,Body (HTML),Option1 Name,Option1 Value,Option2 Name,Option2 Value,Option3 Name,Option3 Value,Variant Name,Variant SKU,Variant Inventory Qty,Exported Inventory Qty,Variant Price,Image Src,Status",
    "street-wheels,Street Wheels,Hard urethane &amp; a round lip.<br>For parks and ledges.,Size,52mm,,,,,,WHL-52,10,10,34.00,,active",
    "street-wheels,,,,54mm,,,,,,WHL-54,4,4,36.00,,",
    "",
  ]);

  await page.getByRole("link", { name: "Import" }).click();
  await page.locator("input[type=file]").setInputFiles({
    name: download.suggestedFilename(),
    mimeType: "text/csv",
    buffer: file,
  });
  await expect(
    page.getByRole("status").filter({ hasText: /· 1 to update$/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Import 1 product" }).click();
  await expect(page.getByText("Imported 1 product.")).toBeVisible();

  expect(await getStoreVariants(storeId)).toEqual(before);
});
