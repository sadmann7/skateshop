import { expect, test } from "@playwright/test";

import {
  connectDemoStore,
  createE2eStripe,
  deliverSignedAccountWebhook,
  setAccountCanAcceptPayments,
} from "./helpers";

const store = "/s/kickflip";
const unavailable = "This store isn't taking orders right now.";

test("a store takes orders in the cart as soon as Stripe reports its account can accept payments", async ({
  page,
}) => {
  const { stripeAccountId } = await connectDemoStore();
  await setAccountCanAcceptPayments(stripeAccountId, false);

  await page.goto(`${store}/classic-deck`);
  await expect(page.getByRole("main")).toContainText(unavailable);
  await expect(page.getByRole("button", { name: "Add to cart" })).toHaveCount(
    0,
  );

  await deliverSignedAccountWebhook(createE2eStripe(), stripeAccountId);

  await page.reload();
  await page.getByRole("radio", { name: '8.0"' }).check();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Added to your cart." }),
  ).toBeVisible();

  await page.goto(`${store}/cart`);
  const summary = page.getByRole("region", { name: "Summary" });
  await expect(
    summary.getByRole("button", { name: "Check out" }),
  ).toBeVisible();
  await expect(summary).not.toContainText(unavailable);
});
