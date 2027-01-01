import { expect, test } from "@playwright/test";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  getStoreVariants,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "e2e-product-import";

const csv = [
  "Handle,Title,Body (HTML),Option1 Name,Option1 Value,Variant SKU,Variant Inventory Qty,Variant Price,Status",
  "curb-wax,Curb Wax,<p>Slides on anything.</p>,Scent,Original,WAX-OG,25,8.50,active",
  "curb-wax,,,,Coconut,WAX-CO,12,9.00,",
  "street-wheels,Street Wheels,,Size,52mm,WHL-52,10,34.00,draft",
  "street-wheels,,,,54mm,WHL-54,4,36.00,",
  "broken,Broken,,,,,,free,",
].join("\n");

test.afterAll(async () => {
  await removeStore(slug);
});

test("previews a Shopify CSV, then updates the matching product and adds the new one", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const ownerId = await getOwnerId();
  const { storeId } = await createStoreWithProduct(slug, ownerId, ["en"]);

  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}/products`));
  await page.getByRole("link", { name: "Import" }).click();
  await expect(
    page.getByRole("heading", { name: "Import products" }),
  ).toBeVisible();

  await page.locator("input[type=file]").setInputFiles({
    name: "products_export.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });

  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "1 new · 1 to update · 1 with errors" }),
  ).toBeVisible();
  const items = page.getByRole("list", { name: "Products in the file" });
  await expect(
    items.getByRole("listitem").filter({ hasText: "Curb Wax" }),
  ).toContainText("Update");
  await expect(
    items.getByRole("listitem").filter({ hasText: "Street Wheels" }),
  ).toContainText("New");
  await expect(
    items.getByRole("listitem").filter({ hasText: "Broken" }),
  ).toContainText("Row 6: Enter a price, such as 24.99.");
  expect(await getStoreVariants(storeId)).toHaveLength(2);

  await page.getByRole("button", { name: "Import 2 products" }).click();
  await expect(page.getByText("Imported 2 products.")).toBeVisible();
  await expect(
    page.getByText("1 product with errors in the file wasn't imported."),
  ).toBeVisible();

  const variants = await getStoreVariants(storeId);
  expect(
    variants
      .map(({ name, sku, price, inventory }) => ({
        name,
        sku,
        price,
        inventory,
      }))
      .sort((a, b) => (a.sku ?? "").localeCompare(b.sku ?? "")),
  ).toEqual([
    { name: "Coconut", sku: "WAX-CO", price: 900, inventory: 12 },
    { name: "Original", sku: "WAX-OG", price: 850, inventory: 25 },
    { name: "52mm", sku: "WHL-52", price: 3400, inventory: 10 },
    { name: "54mm", sku: "WHL-54", price: 3600, inventory: 4 },
  ]);

  await page.getByRole("link", { name: "View products" }).click();
  await expect(page.getByRole("link", { name: "Street Wheels" })).toBeVisible();
});

test("previews a file larger than a server action accepts", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const ownerId = await getOwnerId();
  await createStoreWithProduct(slug, ownerId, ["en"]);
  const body = `<p>${"Maple deck with a medium concave. ".repeat(90)}</p>`;
  const rows = Array.from(
    { length: 600 },
    (_, index) => `deck-${index},Deck ${index},"${body}",49.99`,
  );
  const file = ["Handle,Title,Body (HTML),Variant Price", ...rows].join("\n");
  expect(file.length).toBeGreaterThan(1_800_000);

  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}/products`));
  await page.getByRole("link", { name: "Import" }).click();
  await expect(
    page.getByRole("heading", { name: "Import products" }),
  ).toBeVisible();
  await page.locator("input[type=file]").setInputFiles({
    name: "large.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(file),
  });
  await expect(
    page.getByRole("status").filter({ hasText: "600 new" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Import 600 products" }),
  ).toBeEnabled();
});

test("explains a file with no product rows instead of previewing it", async ({
  page,
}) => {
  const ownerId = await getOwnerId();
  await createStoreWithProduct(slug, ownerId, ["en"]);
  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}/products`));
  await page.getByRole("link", { name: "Import" }).click();
  await expect(
    page.getByRole("heading", { name: "Import products" }),
  ).toBeVisible();

  await page.locator("input[type=file]").setInputFiles({
    name: "headers.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Handle,Title,Variant Price\n"),
  });
  await expect(
    page.getByRole("alert").filter({ hasText: "This file has no products." }),
  ).toHaveText("This file has no products. Add a row under the headings.");
  await expect(page.getByRole("button", { name: "Choose file" })).toBeVisible();
});
