import { expect, type Page, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";
import {
  addCollectionProduct,
  saveCollection,
} from "@skateshop/db/collections";

import {
  addStoreProduct,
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

function getShownVariants(page: Page) {
  return page
    .getByRole("grid", { name: "Inventory" })
    .locator("[role=row]:has([role=gridcell]) [data-column-id=variant]");
}

function getFilter(page: Page, name: string) {
  return page
    .locator("main")
    .getByRole("button", { name: new RegExp(`^${name}`) })
    .first();
}

async function pickFilter(page: Page, filter: string, option: string | RegExp) {
  await getFilter(page, filter).click();
  await page.getByRole("option", { name: option }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("option")).toHaveCount(0);
}

async function addGripTape(storeId: string) {
  const productId = await addStoreProduct(storeId, {
    status: "draft",
    locale: "en",
    name: "Grip Tape",
    description: null,
    slug: "grip-tape",
    variants: [
      { name: "Black", sku: null, price: 1000, inventory: 0 },
      { name: "Clear", sku: null, price: 1200, inventory: 3 },
    ],
  });
  const db = createDb(getDatabaseUrl());
  try {
    const { collectionId } = await saveCollection(db, storeId, null, {
      locale: "en",
      name: "Griptape",
      description: null,
      slug: "griptape",
    });
    if (!collectionId) throw new Error("Could not create a collection.");
    await addCollectionProduct(db, storeId, collectionId, productId);
  } finally {
    await db.$client.end();
  }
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
  await page.evaluate(() => navigator.clipboard.writeText("2026-01-02\ntrue"));
  await getCell(page, "Original", "sku").click();
  await page.keyboard.press("ControlOrMeta+v");
  await expect(getCell(page, "Original", "sku")).toHaveText("2026-01-02");
  await expect(getCell(page, "Coconut", "sku")).toHaveText("true");

  await page.evaluate(() => navigator.clipboard.writeText("30\n40"));
  await getCell(page, "Original", "inventory").click();
  await page.keyboard.press("ControlOrMeta+v");
  await expect(getCell(page, "Coconut", "inventory")).toHaveText("40");
  await expect(summary).toHaveText("2 variants edited");

  await setVariantInventory((await getStoreVariants(storeId))[0]?.id ?? "", 18);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(summary).toHaveText(
    "Saved 2 variants, 1 with stock changed while you edited.",
  );
  await expect(getCell(page, "Original", "inventory")).toHaveText("28");
  await expect(getCell(page, "Original", "changes")).toHaveText(
    "Stock changed to 28 while you edited.",
  );
  await expect(getCell(page, "Coconut", "changes")).toHaveText("Saved");

  expect(await getStoreVariants(storeId)).toMatchObject([
    { name: "Original", sku: "2026-01-02", price: 800, inventory: 28 },
    { name: "Coconut", sku: "true", price: 1050, inventory: 40 },
  ]);

  await typeIntoCell(page, "Coconut", "sku", "2026-01-02");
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
    page.getByText(
      "Curb Wax · Original: Stock sold meanwhile. Reload to see it.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save changes" }),
  ).toBeEnabled();
  await expect(page.getByRole("button", { name: "Discard" })).toBeEnabled();
  expect(await getStoreVariants(storeId)).toMatchObject([
    { sku: "2026-01-02", inventory: 2 },
    { sku: "true", inventory: 40 },
  ]);
});

test("tells the owner when stock changed in another tab while they edited it", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const ownerId = await getOwnerId();
  const { storeId } = await createStoreWithProduct(slug, ownerId, ["en"]);
  const inventoryUrl = getPlatformUrl(`/dashboard/${slug}/inventory`);

  await signInAsOwner(page, ownerId);
  const otherTab = await page.context().newPage();
  await page.goto(inventoryUrl);
  await otherTab.goto(inventoryUrl);
  await expect(getCell(page, "Original", "inventory")).toHaveText("20");
  await expect(getCell(otherTab, "Original", "inventory")).toHaveText("20");

  await typeIntoCell(otherTab, "Original", "inventory", "25");
  await otherTab.getByRole("button", { name: "Save changes" }).click();
  await expect(otherTab.locator("p[role=status]")).toHaveText(
    "Saved 1 variant.",
  );
  await otherTab.close();

  await typeIntoCell(page, "Original", "inventory", "15");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("p[role=status]")).toHaveText(
    "Saved 1 variant, 1 with stock changed while you edited.",
  );
  await expect(getCell(page, "Original", "inventory")).toHaveText("20");
  await expect(getCell(page, "Original", "changes")).toHaveText(
    "Stock changed to 20 while you edited.",
  );
  await expect(
    page.getByText(
      "Curb Wax · Original: Stock changed to 20 while you edited.",
    ),
  ).toBeVisible();
  expect(await getStoreVariants(storeId)).toMatchObject([
    { name: "Original", inventory: 20 },
    { name: "Coconut", inventory: 12 },
  ]);
});

test("rejects an invalid price instead of saving the digits alone", async ({
  page,
}) => {
  const ownerId = await getOwnerId();
  const { storeId } = await createStoreWithProduct(slug, ownerId, ["en"]);
  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}/inventory`));
  await typeIntoCell(page, "Original", "price", "1e3");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByText("Curb Wax · Original: Enter a price, such as 24.99."),
  ).toBeVisible();
  expect(await getStoreVariants(storeId)).toMatchObject([
    { name: "Original", price: 800 },
    { name: "Coconut", price: 900 },
  ]);
});

test("adds and removes stock typed as +10 or −3, and saves with the keyboard", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const ownerId = await getOwnerId();
  const { storeId } = await createStoreWithProduct(slug, ownerId, ["en"]);

  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}/inventory`));
  const summary = page.locator("p[role=status]");
  await expect(getCell(page, "Coconut", "inventory")).toHaveText("12");

  await typeIntoCell(page, "Coconut", "inventory", "+10");
  await expect(getCell(page, "Coconut", "inventory")).toHaveText("22");
  await typeIntoCell(page, "Original", "inventory", "-3");
  await expect(getCell(page, "Original", "inventory")).toHaveText("17");
  await page.evaluate(() => navigator.clipboard.writeText("\u22122"));
  await getCell(page, "Original", "inventory").click();
  await page.keyboard.press("ControlOrMeta+v");
  await expect(getCell(page, "Original", "inventory")).toHaveText("15");
  await expect(summary).toHaveText("2 variants edited");

  await page.keyboard.type("+1");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(summary).toHaveText("Saved 2 variants.");
  await expect(getCell(page, "Original", "inventory")).toHaveText("16");
  expect(await getStoreVariants(storeId)).toMatchObject([
    { name: "Original", inventory: 16 },
    { name: "Coconut", inventory: 22 },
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

test("filters by stock, status and collection without hiding unsaved edits", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const ownerId = await getOwnerId();
  const { storeId } = await createStoreWithProduct(slug, ownerId, ["en"]);
  await addGripTape(storeId);

  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}/inventory`));
  const variants = getShownVariants(page);
  const summary = page.locator("p[role=status]");
  const kept = page.getByText(/you edited stays? in view/);
  await expect(variants).toHaveText(["Original", "Coconut", "Black", "Clear"]);
  await expect(summary).toHaveText("No unsaved changes");
  await expect(
    page.getByRole("button", { name: "Save changes" }),
  ).toBeDisabled();

  await pickFilter(page, "Stock", /Out of stock/);
  await expect(variants).toHaveText(["Black"]);
  await pickFilter(page, "Stock", /Low stock \(1–5\)/);
  await expect(variants).toHaveText(["Black", "Clear"]);
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(variants).toHaveCount(4);

  await typeIntoCell(page, "Coconut", "price", "10.5");
  await typeIntoCell(page, "Original", "sku", "WAX-OG");
  await pickFilter(page, "Status", "Draft");
  await pickFilter(page, "Collection", /Griptape/);
  await expect(variants).toHaveText(["Original", "Coconut", "Black", "Clear"]);
  await expect(kept).toHaveText(
    "2 variants you edited stay in view, though they don't match these filters.",
  );
  await expect(getCell(page, "Coconut", "price")).toHaveText("$10.50");

  await getCell(page, "Original", "sku").click();
  await page.keyboard.press("Delete");
  await expect(summary).toHaveText("1 variant edited");
  await expect(variants).toHaveText(["Original", "Coconut", "Black", "Clear"]);
  await expect(getCell(page, "Original", "sku")).toBeFocused();

  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(summary).toHaveText("Saved 1 variant.");
  await expect(getCell(page, "Coconut", "changes")).toHaveText("Saved");
  await expect(variants).toHaveText(["Original", "Coconut", "Black", "Clear"]);
  const saved = Object.fromEntries(
    (await getStoreVariants(storeId)).map(({ name, sku, price }) => [
      name,
      { sku, price },
    ]),
  );
  expect(saved).toEqual({
    Original: { sku: null, price: 800 },
    Coconut: { sku: null, price: 1050 },
    Black: { sku: null, price: 1000 },
    Clear: { sku: null, price: 1200 },
  });

  await typeIntoCell(page, "Black", "inventory", "9");
  await pickFilter(page, "Stock", /Out of stock/);
  await expect(variants).toHaveText(["Black"]);
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(getCell(page, "Black", "inventory")).toHaveText("0");
  await expect(variants).toHaveText(["Black"]);
  await pickFilter(page, "Status", "Draft");
  await pickFilter(page, "Status", "Active");
  await expect(variants).toHaveCount(0);
  await expect(
    page.getByText("No variants match these filters."),
  ).toBeVisible();
});

test("opens a product from its row by mouse and keyboard, asking first with unsaved edits", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const ownerId = await getOwnerId();
  const { productId } = await createStoreWithProduct(slug, ownerId, ["en"]);
  const inventoryUrl = getPlatformUrl(`/dashboard/${slug}/inventory`);
  const productPath = `/dashboard/${slug}/products/${productId}`;

  await signInAsOwner(page, ownerId);
  await page.goto(inventoryUrl);
  await getCell(page, "Original", "product")
    .getByRole("link", { name: "Curb Wax" })
    .click();
  // The first visit compiles the product editor in `next dev`.
  await expect(page).toHaveURL(getPlatformUrl(productPath), {
    timeout: 60_000,
  });
  await expect(page).toHaveTitle(/Edit product/);

  await page.goto(inventoryUrl);
  await getCell(page, "Coconut", "variant").click();
  await page.keyboard.press("ArrowLeft");
  await expect(getCell(page, "Coconut", "product")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(getCell(page, "Coconut", "variant")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(getPlatformUrl(productPath));

  await page.goto(inventoryUrl);
  await typeIntoCell(page, "Coconut", "price", "10.5");
  page.once("dialog", (dialog) => dialog.dismiss());
  await getCell(page, "Original", "product").getByRole("link").click();
  await expect(page).toHaveURL(inventoryUrl);
  await expect(getCell(page, "Coconut", "price")).toHaveText("$10.50");

  await getCell(page, "Original", "product").click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(getPlatformUrl(productPath));
});
