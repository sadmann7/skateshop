import { expect, type Page, test } from "@playwright/test";
import { placeholderOwnerId } from "@skateshop/db/seed";
import { randomUUID } from "node:crypto";

import {
  addStoreMember,
  createStoreWithoutPayments,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "payments-owner-only-e2e";
const ownSlug = "payments-own-store-e2e";

const pages = {
  staff: ["orders"],
  admin: [
    "orders",
    "discounts",
    "gift-cards",
    "settings/checkout",
    "settings/branding",
  ],
};

async function openStoreInSwitcher(page: Page, from: string, store: string) {
  await page.goto(getPlatformUrl(`/dashboard/${from}/orders`));
  await page.getByRole("button", { name: /switch store$/ }).click();
  return page.getByRole("menu").locator(`a[href="/dashboard/${store}"]`);
}

test.beforeAll(async () => {
  await createStoreWithoutPayments(slug, randomUUID(), placeholderOwnerId);
  await createStoreWithoutPayments(ownSlug, randomUUID(), await getOwnerId());
});

test.afterAll(async () => {
  await removeStore(slug);
  await removeStore(ownSlug);
});

for (const role of ["staff", "admin"] as const) {
  test(`${role} are told the owner sets up payments instead of getting a link to a 404`, async ({
    page,
  }) => {
    const userId = await getOwnerId();
    await addStoreMember(slug, userId, role);
    await signInAsOwner(page, userId);
    for (const path of pages[role]) {
      await page.goto(getPlatformUrl(`/dashboard/${slug}/${path}`));
      await expect(page.getByText(/its owner (sets up|can)/)).toBeVisible();
      await expect(page.locator(`a[href$="/${slug}/payments"]`)).toHaveCount(0);
      await expect(
        page.getByRole("main").getByText(/^Set up payments/),
      ).toHaveCount(0);
    }
    const item = await openStoreInSwitcher(page, ownSlug, slug);
    await expect(item).toContainText("Payments not set up");
  });
}

test("the owner still gets the link to set up payments", async ({ page }) => {
  const userId = await getOwnerId();
  await createStoreWithoutPayments(slug, randomUUID(), userId);
  await signInAsOwner(page, userId);
  const item = await openStoreInSwitcher(page, ownSlug, slug);
  await expect(item).toContainText("Set up payments");
  await page.goto(getPlatformUrl(`/dashboard/${slug}/gift-cards`));
  await expect(page.getByText(/^Set up payments first/)).toBeVisible();
  for (const path of pages.admin.filter((path) => path !== "gift-cards")) {
    await page.goto(getPlatformUrl(`/dashboard/${slug}/${path}`));
    await expect(
      page.getByRole("main").getByText("Set up payments", { exact: true }),
    ).toHaveAttribute("href", `/dashboard/${slug}/payments`);
  }
});
