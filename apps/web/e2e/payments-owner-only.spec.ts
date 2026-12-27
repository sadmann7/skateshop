import { expect, test } from "@playwright/test";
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

const pages = {
  staff: ["orders"],
  admin: ["orders", "discounts", "settings/checkout", "settings/branding"],
};

test.beforeAll(async () => {
  await createStoreWithoutPayments(slug, randomUUID(), placeholderOwnerId);
});

test.afterAll(async () => {
  await removeStore(slug);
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
    }
  });
}

test("the owner still gets the link to set up payments", async ({ page }) => {
  const userId = await getOwnerId();
  await createStoreWithoutPayments(slug, randomUUID(), userId);
  await signInAsOwner(page, userId);
  for (const path of pages.admin) {
    await page.goto(getPlatformUrl(`/dashboard/${slug}/${path}`));
    await expect(
      page.getByRole("main").getByText("Set up payments", { exact: true }),
    ).toHaveAttribute("href", `/dashboard/${slug}/payments`);
  }
});
