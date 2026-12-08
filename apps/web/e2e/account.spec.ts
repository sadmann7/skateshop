import { createClerkClient } from "@clerk/backend";
import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";
import { placeholderOwnerId } from "@skateshop/db/seed";

import { getPlatformUrl, setDemoStoreOwner, signInAsOwner } from "./helpers";

const ownerEmail = "skateshop-account-e2e+clerk_test@example.com";
const ownerPassword = "Kickflip-Ollie-2026!";

const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
let ownerId = "";

test.beforeAll(async () => {
  const { data } = await clerk.users.getUserList({
    emailAddress: [ownerEmail],
  });
  const owner = data[0];
  if (owner) {
    await clerk.users.updateUser(owner.id, {
      firstName: "Sadman",
      lastName: "Owner",
      password: ownerPassword,
    });
    ownerId = owner.id;
  } else {
    const created = await clerk.users.createUser({
      emailAddress: [ownerEmail],
      firstName: "Sadman",
      lastName: "Owner",
      password: ownerPassword,
    });
    ownerId = created.id;
  }
  await setDemoStoreOwner("kickflip", ownerId);
});

test.afterAll(async () => {
  await setDemoStoreOwner("kickflip", placeholderOwnerId);
});

test.beforeEach(async ({ page }) => {
  await setupClerkTestingToken({ page });
});

test("opens the custom account menu in the platform header and dashboard sidebar, then signs out", async ({
  page,
}) => {
  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl("/dashboard"));

  await expect(page.locator(".cl-userButtonTrigger")).toHaveCount(0);

  const headerTrigger = page.getByRole("button", {
    name: /Account menu, Sadman Owner/i,
  });
  await expect(headerTrigger).toBeVisible();
  await headerTrigger.click();

  await expect(page.getByText("Sadman Owner")).toBeVisible();
  await expect(page.getByText(ownerEmail)).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Your stores" }),
  ).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Manage account" }),
  ).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Sign out" })).toBeVisible();

  await page.keyboard.press("Escape");

  await page.goto(getPlatformUrl("/dashboard/kickflip"));
  const sidebarTrigger = page.getByRole("button", { name: /Sadman Owner/i });
  await expect(sidebarTrigger).toBeVisible();
  await sidebarTrigger.focus();
  await page.keyboard.press("Enter");

  await expect(
    page.getByRole("menuitem", { name: "Your stores" }),
  ).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Manage account" }),
  ).toBeVisible();

  await page.getByRole("menuitem", { name: "Your stores" }).click();
  await page.waitForURL(getPlatformUrl("/dashboard"));

  await headerTrigger.click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL(getPlatformUrl("/"));
  await expect(
    page.getByRole("banner").getByRole("link", { name: "Sign in" }),
  ).toBeVisible();
});
