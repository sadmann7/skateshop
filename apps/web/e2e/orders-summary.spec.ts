import { expect, test } from "@playwright/test";
import { placeholderOwnerId } from "@skateshop/db/seed";

import {
  connectDemoStore,
  deleteOrders,
  getOwnerId,
  getPlatformUrl,
  insertPaidOrders,
  setDemoStoreOwner,
  signInAsOwner,
} from "./helpers";

const store = "kickflip";
const dayMs = 24 * 60 * 60 * 1000;
let orderIds: string[] = [];

test.afterAll(async () => {
  await deleteOrders(orderIds);
  await setDemoStoreOwner(store, placeholderOwnerId);
});

test("orders counts the same 30 days as the overview", async ({ page }) => {
  test.setTimeout(120_000);
  const { storeId, stripeAccountId } = await connectDemoStore();
  orderIds = await insertPaidOrders(storeId, stripeAccountId, [
    new Date(Date.now() - 40 * dayMs),
    new Date(),
  ]);
  const ownerId = await getOwnerId();
  await setDemoStoreOwner(store, ownerId);
  await signInAsOwner(page, ownerId);

  await page.goto(getPlatformUrl(`/dashboard/${store}`));
  const overviewOrders = page
    .locator("dt", { hasText: /^Orders$/ })
    .locator("xpath=following-sibling::dd[1]");
  await expect(overviewOrders).toHaveText(/^\d+$/);
  const count = Number(await overviewOrders.textContent());
  const sales = await page
    .locator("dt", { hasText: /^Net sales$/ })
    .locator("xpath=following-sibling::dd[1]")
    .textContent();

  await page.goto(getPlatformUrl(`/dashboard/${store}/orders`));
  await expect(page.getByText(/in the last 30 days$/)).toHaveText(
    `${count === 1 ? "1 order" : `${count} orders`} · ${sales} after refunds in the last 30 days`,
  );
});
