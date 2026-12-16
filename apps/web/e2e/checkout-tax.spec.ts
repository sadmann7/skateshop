import { expect, test } from "@playwright/test";
import { placeholderOwnerId } from "@skateshop/db/seed";

import {
  completeStripeCheckout,
  connectDemoStore,
  getOrderTax,
  getOwnerId,
  getPlatformUrl,
  getStoreSubdomainUrl,
  setDemoStoreOwner,
  setStoreTax,
  setUpStripeTax,
  signInAsOwner,
} from "./helpers";

let storeId: string;
let stripeAccountId: string;
let ownerId: string;

test.beforeAll(async () => {
  ({ storeId, stripeAccountId } = await connectDemoStore());
  ownerId = await getOwnerId();
  await setDemoStoreOwner("kickflip", ownerId);
  await setUpStripeTax(stripeAccountId);
});

test.afterAll(async () => {
  await setStoreTax(storeId, false);
  await setDemoStoreOwner("kickflip", placeholderOwnerId);
});

test("an owner turns on tax and the buyer pays it in Stripe Checkout", async ({
  page,
}) => {
  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl("/dashboard/kickflip/settings/checkout"));
  const tax = page.locator("section").filter({
    has: page.getByRole("heading", { name: "Tax", exact: true }),
  });
  await expect(tax.getByText("Ready in Stripe")).toBeVisible({
    timeout: 30_000,
  });
  await tax.getByRole("switch", { name: "Charge tax at checkout" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Save changes" }).getByRole("status"),
  ).toHaveText("Saved");

  await page.goto(getStoreSubdomainUrl("kickflip", "/classic-deck"));
  await page.getByRole("radio", { name: '8.25"' }).check();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await page.getByRole("link", { name: "View cart" }).click();
  await page.getByRole("button", { name: "Check out" }).click();
  await completeStripeCheckout(page, `buyer-${Date.now()}@example.com`);
  await page.waitForURL(/\/checkout\?session_id=cs_/, { timeout: 45_000 });
  await expect(page.getByText("Tax", { exact: true })).toBeVisible();
  const sessionId = new URL(page.url()).searchParams.get("session_id") ?? "";

  const order = await getOrderTax(storeId, sessionId);
  expect(order?.status).toBe("paid");
  expect(order?.taxTotal).toBeGreaterThan(0);
  expect(order?.total).toBe(
    (order?.subtotal ?? 0) +
      (order?.shippingTotal ?? 0) +
      (order?.taxTotal ?? 0),
  );

  await page.goto(getPlatformUrl(`/dashboard/kickflip/orders/${order?.id}`));
  await expect(page.getByText("Tax", { exact: true })).toBeVisible();
});
