import { expect, type Page, test } from "@playwright/test";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  getProductStatus,
  getStoreSubdomainUrl,
  getStoreVariants,
  removeStore,
  setVariantInventory,
  signInAsOwner,
} from "./helpers";

const slug = "inventory-e2e";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test.afterAll(async () => {
  await removeStore(slug);
});

function getCell(page: Page, variant: string, columnId: string) {
  return page
    .getByRole("row")
    .filter({ hasText: variant })
    .locator(`[data-column-id="${columnId}"]`);
}

function getStatus(page: Page, variant: string) {
  return getCell(page, variant, "status").locator(
    "[data-slot=data-grid-cell-content]",
  );
}

async function typeIntoCell(
  page: Page,
  variant: string,
  columnId: string,
  text: string,
) {
  await getCell(page, variant, columnId).click();
  await page.keyboard.type(text);
  await page.keyboard.press("Enter");
}

test("edits, pastes and saves stock and prices across variants", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const ownerId = await getOwnerId();
  const { storeId } = await createStoreWithProduct(slug, ownerId, ["en"]);

  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}/inventory`));
  const grid = page.getByRole("grid", { name: "Inventory" });
  const summary = page.locator("p[role=status]");
  await expect(grid).toBeVisible();
  await expect(getCell(page, "Original", "price")).toHaveText("$8.00");
  await expect(getCell(page, "Coconut", "inventory")).toHaveText("12");

  const theme = await page.locator("html").getAttribute("class");
  await getCell(page, "Original", "variant").click();
  await page.keyboard.press("d");
  await expect(page.locator("html")).toHaveAttribute("class", theme ?? "");

  await typeIntoCell(page, "Coconut", "price", "10.5");
  await typeIntoCell(page, "Original", "sku", "WAX-OG");

  await page.evaluate(() => navigator.clipboard.writeText("30\n40"));
  await getCell(page, "Original", "inventory").click();
  await page.keyboard.press("ControlOrMeta+v");
  await expect(getCell(page, "Coconut", "inventory")).toHaveText("40");
  await expect(summary).toHaveText("2 variants edited");

  await setVariantInventory((await getStoreVariants(storeId))[0]?.id ?? "", 18);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(summary).toHaveText("Saved 2 variants.");
  await expect(getCell(page, "Original", "inventory")).toHaveText("28");
  await expect(getCell(page, "Original", "changes")).toHaveText("Saved");

  expect(await getStoreVariants(storeId)).toMatchObject([
    { name: "Original", sku: "WAX-OG", price: 800, inventory: 28 },
    { name: "Coconut", sku: null, price: 1050, inventory: 40 },
  ]);

  await typeIntoCell(page, "Coconut", "sku", "WAX-OG");
  await setVariantInventory((await getStoreVariants(storeId))[0]?.id ?? "", 2);
  await typeIntoCell(page, "Original", "inventory", "0");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(summary).toHaveText("2 variants need attention.");
  await expect(getCell(page, "Coconut", "changes")).toHaveText(
    "Another variant uses this SKU.",
  );
  await expect(getCell(page, "Original", "changes")).toHaveText(
    "Stock sold meanwhile. Reload to see it.",
  );
  await expect(
    page.getByRole("button", { name: "Save changes" }),
  ).toBeEnabled();
  await expect(page.getByRole("button", { name: "Discard" })).toBeEnabled();
  expect(await getStoreVariants(storeId)).toMatchObject([
    { sku: "WAX-OG", inventory: 2 },
    { sku: null, inventory: 40 },
  ]);
});

test("sets a product active or draft from any of its variants, by mouse and keyboard", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const ownerId = await getOwnerId();
  const { productId } = await createStoreWithProduct(slug, ownerId, ["en"]);
  const productUrl = getStoreSubdomainUrl(slug, "/curb-wax");

  await signInAsOwner(page, ownerId);
  await page.goto(productUrl);
  await expect(page.getByRole("heading", { name: "Curb Wax" })).toBeVisible();
  await page.goto(getPlatformUrl(`/dashboard/${slug}/inventory`));
  const summary = page.locator("p[role=status]");
  const listbox = page.getByRole("listbox", { name: "Status" });
  await expect(getStatus(page, "Original")).toHaveText("Active");

  await getCell(page, "Original", "status").click();
  await getCell(page, "Original", "status").click();
  await expect(listbox).toBeVisible();
  await page.getByRole("option", { name: "Draft" }).click();
  await expect(listbox).toBeHidden();
  await expect(getStatus(page, "Original")).toHaveText("Draft");
  await expect(getStatus(page, "Coconut")).toHaveText("Draft");
  await expect(summary).toHaveText("2 variants edited");
  await expect(getCell(page, "Original", "status")).toBeFocused();

  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(summary).toHaveText("Saved 2 variants.");
  await expect(getCell(page, "Coconut", "changes")).toHaveText("Saved");
  expect(await getProductStatus(productId)).toBe("draft");

  await getCell(page, "Coconut", "status").click();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option", { name: "Draft" })).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Escape");
  await expect(listbox).toBeHidden();
  await expect(getCell(page, "Coconut", "status")).toBeFocused();
  await expect(getStatus(page, "Coconut")).toHaveText("Draft");

  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(listbox).toBeHidden();
  await expect(getStatus(page, "Original")).toHaveText("Active");
  await expect(getStatus(page, "Coconut")).toHaveText("Active");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option", { name: "Active" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(listbox).toBeHidden();
  await expect(getCell(page, "Coconut", "changes")).toBeFocused();

  await page.getByRole("button", { name: "Discard" }).click();
  await expect(getStatus(page, "Coconut")).toHaveText("Draft");
  await page.goto(productUrl);
  await expect(page.getByRole("heading", { name: "Curb Wax" })).toHaveCount(0);
});

test("stretches every column in proportion to its size to fill the grid", async ({
  page,
}) => {
  const ownerId = await getOwnerId();
  await createStoreWithProduct(slug, ownerId, ["en"]);

  await signInAsOwner(page, ownerId);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(getPlatformUrl(`/dashboard/${slug}/inventory`));
  const grid = page.getByRole("grid", { name: "Inventory" });
  await expect(getCell(page, "Original", "price")).toHaveText("$8.00");

  const sizes: Record<string, number> = {
    product: 180,
    variant: 120,
    sku: 150,
    price: 110,
    inventory: 100,
    status: 110,
    changes: 44,
  };
  const layout = await grid.evaluate((element) => ({
    gridWidth: element.clientWidth,
    headers: [...element.querySelectorAll("[role=columnheader]")].map(
      (header) => ({
        id: header.getAttribute("data-column-id") ?? "",
        width: header.getBoundingClientRect().width,
      }),
    ),
    cells: [
      ...element.querySelectorAll(
        "[role=row]:has([role=gridcell]) [role=gridcell]",
      ),
    ]
      .slice(0, 7)
      .map((cell) => cell.getBoundingClientRect().width),
  }));

  const totalSize = Object.values(sizes).reduce((sum, size) => sum + size, 0);
  const scale = layout.gridWidth / totalSize;
  expect(scale).toBeGreaterThan(1);
  expect(layout.headers.map((header) => header.id)).toEqual(Object.keys(sizes));
  for (const [index, header] of layout.headers.entries()) {
    expect(header.width).toBeCloseTo((sizes[header.id] ?? 0) * scale, 0);
    expect(layout.cells[index]).toBeCloseTo(header.width, 0);
  }
});
