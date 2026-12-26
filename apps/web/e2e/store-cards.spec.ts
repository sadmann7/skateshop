import { expect, test } from "@playwright/test";
import { placeholderOwnerId } from "@skateshop/db/seed";

import {
  connectDemoStore,
  deleteOrders,
  getOwnerId,
  getPlatformUrl,
  getStoreSubdomainUrl,
  insertPaidOrders,
  setDemoStoreOwner,
  signInAsOwner,
} from "./helpers";

const store = "kickflip";
let orderIds: string[] = [];

test.afterAll(async () => {
  await deleteOrders(orderIds);
  await setDemoStoreOwner(store, placeholderOwnerId);
});

test("a store card opens the store's dashboard from anywhere outside its own links", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const { storeId, stripeAccountId } = await connectDemoStore();
  orderIds = await insertPaidOrders(storeId, stripeAccountId, [new Date()]);
  const ownerId = await getOwnerId();
  await setDemoStoreOwner(store, ownerId);
  await signInAsOwner(page, ownerId);

  await page.goto(getPlatformUrl("/dashboard"));
  const header = page.getByRole("navigation", { name: "Account" });
  await expect(header.getByRole("link", { name: "Dashboard" })).toHaveCount(0);

  const card = page.getByRole("listitem").filter({
    has: page.getByRole("link", { name: "Kickflip Supply", exact: true }),
  });
  await expect(card.locator("a a")).toHaveCount(0);
  await expect(card.getByRole("link", { name: "Open store" })).toHaveCount(0);

  await card.getByText(/live products$/).click({ force: true });
  await page.waitForURL(getPlatformUrl(`/dashboard/${store}`));

  await page.goto(getPlatformUrl("/dashboard"));
  await card.getByRole("link", { name: /to ship$/ }).click();
  await page.waitForURL(
    getPlatformUrl(`/dashboard/${store}/orders?status=paid`),
  );

  await page.goto(getPlatformUrl("/dashboard"));
  await card.getByRole("link", { name: "Taking payments" }).click();
  await page.waitForURL(getPlatformUrl(`/dashboard/${store}/payments`));

  await page.goto(getPlatformUrl("/dashboard"));
  const address = card.getByRole("link", { name: /kickflip\.localhost/ });
  await expect(address).toHaveAttribute("href", getStoreSubdomainUrl(store));
  await address.click();
  await page.waitForURL(`${getStoreSubdomainUrl(store)}/`);

  await page.goto(getPlatformUrl("/account"));
  await expect(header.getByRole("link", { name: "Dashboard" })).toBeVisible();
});
