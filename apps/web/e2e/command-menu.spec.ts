import { expect, type Page, test } from "@playwright/test";
import { placeholderOwnerId } from "@skateshop/db/seed";

import {
  deleteOrders,
  getDemoStoreProduct,
  getOwnerId,
  getPlatformUrl,
  insertPaidOrders,
  setDemoStoreOwner,
  signInAsOwner,
} from "./helpers";

const store = "rayo";
let orderIds: string[] = [];

test.afterAll(async () => {
  await deleteOrders(orderIds);
  await setDemoStoreOwner(store, placeholderOwnerId);
  await setDemoStoreOwner("kickflip", placeholderOwnerId);
});

function commandMenu(page: Page) {
  return page.getByRole("dialog", { name: "Command menu" });
}

function searchField(page: Page) {
  return commandMenu(page).getByRole("combobox", {
    name: "Search pages, products, orders and customers",
  });
}

test("the command menu opens from the keyboard and jumps to pages, products, orders and customers", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const ownerId = await getOwnerId();
  await setDemoStoreOwner(store, ownerId);
  const { storeId, productId, productName } = await getDemoStoreProduct(store);
  orderIds = await insertPaidOrders(storeId, "acct_e2e_command_menu", [
    new Date(),
  ]);
  const [orderId = ""] = orderIds;
  await signInAsOwner(page, ownerId);

  await page.goto(getPlatformUrl(`/dashboard/${store}`));
  await page.getByRole("button", { name: "Search" }).waitFor();

  await page.keyboard.press("ControlOrMeta+k");
  await expect(commandMenu(page)).toBeVisible();
  await expect(searchField(page)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Tab");
  await expect(commandMenu(page).getByRole("option").first()).not.toBeFocused();
  await expect(
    commandMenu(page).locator('[data-slot="command-item"]:focus'),
  ).toHaveCount(0);
  await searchField(page).focus();
  await expect(
    commandMenu(page).getByRole("option", { name: /^Products/ }),
  ).toHaveAttribute("aria-keyshortcuts", "P");

  await searchField(page).fill(productName.slice(0, 6));
  const productOption = commandMenu(page).getByRole("option", {
    name: productName,
  });
  await expect(productOption).toBeVisible();
  await productOption.hover();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(
    getPlatformUrl(`/dashboard/${store}/products/${productId}`),
  );
  await expect(commandMenu(page)).toBeHidden();

  await page.getByRole("button", { name: "Search" }).click();
  const orderNumber = `#${orderId.slice(0, 8).toUpperCase()}`;
  await searchField(page).fill(orderNumber);
  await expect(
    commandMenu(page).getByRole("option", { name: new RegExp(orderNumber) }),
  ).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(
    getPlatformUrl(`/dashboard/${store}/orders/${orderId}`),
  );

  await page.keyboard.press("ControlOrMeta+k");
  await searchField(page).fill("e2e-orders@");
  const customer = commandMenu(page).getByRole("option", {
    name: "e2e-orders@example.com",
    exact: true,
  });
  await expect(customer).toBeVisible();
  await customer.hover();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(
    getPlatformUrl(`/dashboard/${store}/customers/${orderId}`),
  );

  await page.locator("body").click({ position: { x: 1, y: 1 } });
  await page.keyboard.press("p");
  await expect(page).toHaveURL(getPlatformUrl(`/dashboard/${store}/products`));
  await page.keyboard.press("o");
  await expect(page).toHaveURL(getPlatformUrl(`/dashboard/${store}/orders`));

  await page.keyboard.press("ControlOrMeta+k");
  await searchField(page).fill("switch");
  await page.keyboard.press("Enter");
  await expect(
    commandMenu(page).getByRole("option", { name: "All stores" }),
  ).toBeVisible();
  await page.keyboard.press("Backspace");
  await expect(
    commandMenu(page).getByRole("option", { name: "Switch store…" }),
  ).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(commandMenu(page)).toBeHidden();
  await expect(page.getByRole("button", { name: "Search" })).toBeFocused();

  await page.goto(getPlatformUrl(`/dashboard/${store}/settings/general`));
  const english = page.getByRole("switch", { name: "English" });
  await expect(async () => {
    if (await english.isChecked()) await english.click();
    await expect(english).not.toBeChecked({ timeout: 1000 });
  }).toPass();
  await expect(
    page
      .getByRole("region", { name: "Save changes" })
      .getByText("Unsaved changes"),
  ).toBeVisible();
  let leavePrompt = "";
  page.once("dialog", async (dialog) => {
    leavePrompt = dialog.message();
    await dialog.dismiss();
  });
  await page.keyboard.press("p");
  await expect.poll(() => leavePrompt).toMatch(/^Leave this page\?/);
  await expect(page).toHaveURL(
    getPlatformUrl(`/dashboard/${store}/settings/general`),
  );

  await page.goto(getPlatformUrl(`/dashboard/${store}/products/${productId}`));
  await page.getByLabel("Name", { exact: true }).fill("Unsaved name");
  await page.getByRole("heading", { level: 2 }).first().click();
  leavePrompt = "";
  page.once("dialog", async (dialog) => {
    leavePrompt = dialog.message();
    await dialog.dismiss();
  });
  await page.keyboard.press("o");
  await expect.poll(() => leavePrompt).toMatch(/^Leave this page\?/);
  await expect(page).toHaveURL(
    getPlatformUrl(`/dashboard/${store}/products/${productId}`),
  );
});

test("the command menu finds products by SKU and without accents", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const ownerId = await getOwnerId();
  await setDemoStoreOwner("kickflip", ownerId);
  await signInAsOwner(page, ownerId);

  await page.goto(getPlatformUrl("/dashboard/kickflip"));
  await page.getByRole("button", { name: "Search" }).click();

  await searchField(page).fill("kf-trk");
  await expect(
    commandMenu(page).getByRole("option", { name: /Standard Trucks/ }),
  ).toContainText("KF-TRK-");

  await searchField(page).fill("estandar");
  await expect(
    commandMenu(page).getByRole("option", { name: /Standard Trucks/ }),
  ).toBeVisible();
});
