import { expect, test } from "@playwright/test";

import {
  createStoreWithoutPayments,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const store = "payments-setup-e2e";
// A fixed ID lets Stripe's idempotency key reuse one sandbox account for 24 hours.
const storeId = "00000000-0000-4000-8000-0000000005e2";
const startButton = /Connect Stripe|Set up payments/;

test.afterAll(async () => {
  await removeStore(store);
});

test("payments starts Stripe from one button and offers to continue an unfinished account", async ({
  page,
}) => {
  test.setTimeout(150_000);
  const ownerId = await getOwnerId();
  await createStoreWithoutPayments(store, storeId, ownerId);
  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${store}/payments`));

  const start = page.getByRole("button", { name: startButton });
  await start.click();
  await expect(
    page.getByRole("region", { name: "Stripe setup" }),
  ).toBeFocused();
  const stripe = page
    .frameLocator("iframe[src*='connect-js.stripe.com']")
    .first();
  await expect(stripe.getByRole("button").first()).toBeVisible({
    timeout: 60_000,
  });
  await expect(start).toBeHidden();
  await expect(
    page.getByRole("region", { name: "Stripe setup" }),
  ).toContainText("If you close it before the end, start it again here");

  await page.reload();
  await expect(
    page.getByRole("region", { name: "Payments status" }),
  ).toContainText("Continue setup");
  await expect(stripe.getByRole("button").first()).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByRole("button", { name: startButton })).toHaveCount(0);
});
