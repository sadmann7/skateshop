import { expect, test } from "@playwright/test";
import { placeholderOwnerId } from "@skateshop/db/seed";

import {
  getOwnerId,
  getPlatformUrl,
  setDemoStoreOwner,
  signInAsOwner,
} from "./helpers";

// Caching kickflip, the demo store, would hide the Stripe account other specs connect later.
const store = "rayo";
const blockingRoute =
  /^Error: Route "([^"]+)": (Next\.js encountered|Could not validate `instant`)/;

test.afterAll(async () => {
  await setDemoStoreOwner(store, placeholderOwnerId);
});

test("dashboard and store routes render without blocking route errors", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const ownerId = await getOwnerId();
  const { productId, productSlug } = await setDemoStoreOwner(store, ownerId);

  const blockedRoutes = new Set<string>();
  page.on("console", (message) => {
    const match = message.text().match(blockingRoute);
    if (message.type() === "error" && match?.[1]) blockedRoutes.add(match[1]);
  });

  await signInAsOwner(page, ownerId);
  for (const path of [
    "/dashboard",
    "/dashboard/new",
    `/dashboard/${store}`,
    `/dashboard/${store}/orders`,
    `/dashboard/${store}/orders/00000000-0000-4000-8000-000000000000`,
    `/dashboard/${store}/products`,
    `/dashboard/${store}/products/new`,
    `/dashboard/${store}/products/${productId}`,
    `/dashboard/${store}/payments`,
    `/dashboard/${store}/settings/general`,
    `/dashboard/${store}/settings/branding`,
    `/dashboard/${store}/settings/notifications`,
    `/dashboard/${store}/settings/checkout`,
    `/dashboard/${store}/settings/domain`,
    `/dashboard/${store}/settings/developers`,
    `/dashboard/${store}/shipping`,
    `/s/${store}`,
    `/s/${store}/${encodeURIComponent(productSlug)}`,
    `/s/${store}/cart`,
    `/s/${store}/checkout?session_id=cs_test_e2e_missing`,
  ]) {
    const response = await page.goto(getPlatformUrl(path), {
      waitUntil: "load",
    });
    expect(response?.status(), path).toBeLessThan(500);
    await page.waitForTimeout(3_000);
  }

  expect([...blockedRoutes].sort()).toEqual([]);
});
