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

test("orders opened from the overview counts the same 30 days", async ({
  page,
}) => {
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

  await overviewOrders.getByRole("link").click();
  await expect(page).toHaveURL(/\/orders\?date=/);
  await expect(page.getByText(/ after refunds from /)).toContainText(
    `${count === 1 ? "1 order" : `${count} orders`} · ${sales} after refunds from `,
  );
});
