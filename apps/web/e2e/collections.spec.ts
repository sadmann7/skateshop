import { expect, type Page, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";
import { saveProduct } from "@skateshop/db/catalog";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "collections-e2e";

test.afterAll(async () => {
  await removeStore(slug);
});

async function addProduct(storeId: string, name: string, handle: string) {
  const db = createDb(getDatabaseUrl());
  try {
    const result = await saveProduct(db, storeId, null, {
      status: "active",
      locale: "en",
      name,
      description: null,
      slug: handle,
      variants: [{ name: "One", sku: null, price: 700, inventory: 5 }],
    });
    if (!result.productId) throw new Error(`Could not create ${name}.`);
    return result.productId;
  } finally {
    await db.$client.end();
  }
}

function productRows(page: Page) {
  return page
    .getByRole("group", { name: "Products" })
    .getByRole("listitem")
    .getByRole("link");
}

test("an owner makes a translated collection, fills it, orders it and picks it from the product editor", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const ownerId = await getOwnerId();
  const { storeId, productId } = await createStoreWithProduct(slug, ownerId, [
    "en",
    "es",
  ]);
  await addProduct(storeId, "Ledge Wax", "ledge-wax");

  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}/collections`));
  await expect(
    page.getByRole("heading", { name: "Make your first collection" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "New collection" }).click();

  await page.getByLabel("Name", { exact: true }).fill("Wax");
  await expect(page.getByLabel("URL handle", { exact: true })).toHaveValue(
    "wax",
  );
  await page.getByRole("tab", { name: /Spanish/ }).click();
  await page.getByLabel("Name in Spanish").fill("Ceras");
  await page.getByRole("button", { name: /^Create/ }).click();
  await page.waitForURL(/\/collections\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { name: "Wax" })).toBeVisible();

  const search = page.getByLabel("Add a product");
  await search.fill("zzzz");
  await expect(page.getByText("No products match.")).toBeVisible();
  await search.fill("Curb");
  await page.getByRole("option", { name: "Curb Wax" }).click();
  await expect(productRows(page)).toHaveText(["Curb Wax"]);
  await search.fill("Ledge");
  await page.getByRole("option", { name: "Ledge Wax" }).click();
  await expect(productRows(page)).toHaveText(["Curb Wax", "Ledge Wax"]);

  await page.getByRole("button", { name: "Reorder Ledge Wax" }).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Space");
  await expect(productRows(page)).toHaveText(["Ledge Wax", "Curb Wax"]);
  await expect(
    page.getByRole("list", { name: "Products in this collection" }),
  ).not.toHaveAttribute("aria-busy");
  await page.reload();
  await expect(productRows(page)).toHaveText(["Ledge Wax", "Curb Wax"]);
  await expect(
    page.getByRole("tab", { name: /Spanish/ }),
  ).not.toHaveAccessibleName(/not translated/);

  await page.goto(getPlatformUrl(`/dashboard/${slug}/products/${productId}`));
  await expect(
    page.getByRole("button", { name: "Remove from Wax" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Remove from Wax" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Removed from Wax." }),
  ).toBeAttached();

  await page.goto(getPlatformUrl(`/dashboard/${slug}/collections`));
  await expect(page.getByText("1 product", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Wax" }).click();
  await expect(productRows(page)).toHaveText(["Ledge Wax"]);

  await page.getByRole("button", { name: "Remove Ledge Wax" }).click();
  await expect(page.getByText("No products yet.")).toBeVisible();

  await page.getByRole("button", { name: "Delete collection" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click();
  await page.waitForURL(/\/collections$/);
  await expect(
    page.getByRole("heading", { name: "Make your first collection" }),
  ).toBeVisible();
});
