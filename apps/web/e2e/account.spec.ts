import { createClerkClient } from "@clerk/backend";
import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, type Page, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";
import { placeholderOwnerId } from "@skateshop/db/seed";
import { upsertClerkUser } from "@skateshop/db/users";
import { createHmac } from "node:crypto";

import { getRunUserEmail } from "./clerk-test-users";
import { getPlatformUrl, setDemoStoreOwner, signInAsOwner } from "./helpers";

const testCode = "424242";
const ownerEmail = "skateshop-account-e2e+clerk_test@example.com";
const ownerPassword = "Kickflip-Ollie-2026!";

const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
let ownerId = "";
const cleanupUserIds: string[] = [];
const cleanupStoreSlugs: string[] = [];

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
  if (ownerId) {
    await clerk.users.updateUser(ownerId, {
      firstName: "Sadman",
      lastName: "Owner",
      password: ownerPassword,
    });
  }
  const db = createDb(getDatabaseUrl());
  try {
    for (const slug of cleanupStoreSlugs) {
      await db.$client.query("delete from skateshop.stores where slug = $1", [
        slug,
      ]);
    }
    for (const userId of cleanupUserIds) {
      await clerk.users.deleteUser(userId).catch(() => undefined);
      await db.$client.query("delete from skateshop.users where id = $1", [
        userId,
      ]);
    }
  } finally {
    await db.$client.end();
  }
});

test.beforeEach(async ({ page }) => {
  await setupClerkTestingToken({ page });
});

async function completeReverificationIfPrompted(page: Page, password: string) {
  const dialog = page.getByRole("dialog", { name: "Confirm it's you" });
  const appeared = await dialog
    .waitFor({ state: "visible", timeout: 4000 })
    .then(() => true)
    .catch(() => false);
  if (!appeared) return;

  const passwordInput = dialog.getByLabel("Password", { exact: true });
  await expect(passwordInput).toBeVisible();
  await passwordInput.fill(password);
  await dialog.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(dialog).toBeHidden();
}

async function deliverSignedClerkUserDeletedWebhook(userId: string) {
  const secret = process.env.CLERK_WEBHOOK_SIGNING_SECRET;
  if (!secret) throw new Error("CLERK_WEBHOOK_SIGNING_SECRET is not set.");

  const svixId = `msg_e2e_${Date.now()}`;
  const svixTimestamp = String(Math.floor(Date.now() / 1000));
  const payload = JSON.stringify({
    type: "user.deleted",
    data: { id: userId, deleted: true, object: "user" },
  });
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const signature = createHmac("sha256", key)
    .update(`${svixId}.${svixTimestamp}.${payload}`)
    .digest("base64");

  const response = await fetch(getPlatformUrl("/api/webhooks/clerk"), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": `v1,${signature}`,
    },
    body: payload,
  });
  if (response.status !== 204) {
    throw new Error(
      `Clerk webhook returned ${response.status}: ${await response.text()}`,
    );
  }
}

test("opens the custom account menu, navigates to /account and signs out", async ({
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
  await page.getByRole("menuitem", { name: "Manage account" }).click();
  await page.waitForURL(getPlatformUrl("/account"));
  await expect(page.getByRole("heading", { name: "Account" })).toBeVisible();

  await page.goto(getPlatformUrl("/dashboard/kickflip"));
  const sidebarTrigger = page.getByRole("button", { name: /Sadman Owner/i });
  await expect(sidebarTrigger).toBeVisible();
  await sidebarTrigger.focus();
  await page.keyboard.press("Enter");

  await page.getByRole("menuitem", { name: "Manage account" }).click();
  await page.waitForURL(getPlatformUrl("/account"));

  await page
    .getByRole("button", { name: /Account menu, Sadman Owner/i })
    .click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL(getPlatformUrl("/"));
  await expect(
    page.getByRole("banner").getByRole("link", { name: "Sign in" }),
  ).toBeVisible();
});

test("edits profile name, manages a secondary email and lists active sessions", async ({
  page,
}) => {
  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl("/account"));

  await expect(page.getByRole("heading", { name: "Account" })).toBeVisible();
  await expect(page.getByText("This device")).toBeVisible();

  const firstName = page.getByLabel("First name");
  const lastName = page.getByLabel("Last name");
  await expect(firstName).toHaveValue("Sadman");
  await firstName.fill("Tony");
  await lastName.fill("Hawk");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("First name")).toHaveValue("Tony");
  await expect(page.getByLabel("Last name")).toHaveValue("Hawk");
  await expect(
    page.getByRole("button", { name: /Account menu, Tony Hawk/i }),
  ).toBeVisible();

  const secondaryEmail = `skateshop-second-${Date.now()}+clerk_test@example.com`;
  await page.getByRole("button", { name: "Add email" }).click();
  await page.getByLabel("Email address").fill(secondaryEmail);
  await page.getByRole("button", { name: "Send verification code" }).click();
  await completeReverificationIfPrompted(page, ownerPassword);

  const codeField = page.getByLabel("Verification code");
  await expect(codeField).toBeVisible();
  await codeField.pressSequentially(testCode);

  const emailRow = page.locator("li", { hasText: secondaryEmail });
  await expect(emailRow).toBeVisible();
  await expect(emailRow.getByText("Unverified")).toHaveCount(0);

  await emailRow.getByRole("button", { name: "Remove" }).click();
  await completeReverificationIfPrompted(page, ownerPassword);
  await expect(emailRow).toHaveCount(0);

  await page.getByLabel("First name").fill("Sadman");
  await page.getByLabel("Last name").fill("Owner");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();
});

test("blocks account deletion while a store is active, then deletes after archiving and clears personal details via the webhook", async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const deleteEmail = getRunUserEmail(`delete-${suffix}`);
  const tempSlug = `del-test-${suffix}`;
  const tempUser = await clerk.users.createUser({
    emailAddress: [deleteEmail],
    firstName: "Delete",
    lastName: "Me",
    password: ownerPassword,
  });
  cleanupUserIds.push(tempUser.id);
  cleanupStoreSlugs.push(tempSlug);

  const db = createDb(getDatabaseUrl());
  try {
    await upsertClerkUser(db, {
      id: tempUser.id,
      first_name: "Delete",
      last_name: "Me",
      image_url: "https://img.clerk.com/delete-me",
      primary_email_address_id: tempUser.primaryEmailAddressId,
      email_addresses: tempUser.emailAddresses.map((entry) => ({
        id: entry.id,
        email_address: entry.emailAddress,
      })),
      updated_at: Date.now(),
    });
    await db.$client.query(
      `insert into skateshop.stores (slug, name, owner_id, locales)
       values ($1, 'Delete Keep Test', $2, '{en}')`,
      [tempSlug, tempUser.id],
    );
  } finally {
    await db.$client.end();
  }

  await signInAsOwner(page, tempUser.id);
  await page.goto(getPlatformUrl("/account"));

  await expect(
    page.getByText(/You still have 1 active store\./i),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Delete account" }),
  ).toHaveCount(0);

  const archiveDb = createDb(getDatabaseUrl());
  try {
    await archiveDb.$client.query(
      "update skateshop.stores set archived_at = now() where slug = $1",
      [tempSlug],
    );
  } finally {
    await archiveDb.$client.end();
  }

  await page.reload();
  await page.getByRole("button", { name: "Delete account" }).click();
  const alertDialog = page.getByRole("alertdialog", {
    name: "Delete your account?",
  });
  await expect(alertDialog).toBeVisible();
  await alertDialog.getByRole("button", { name: "Delete account" }).click();
  await completeReverificationIfPrompted(page, ownerPassword);

  await page.waitForURL(getPlatformUrl("/"));

  await expect(clerk.users.getUser(tempUser.id)).rejects.toThrow();

  await deliverSignedClerkUserDeletedWebhook(tempUser.id);

  const verifyDb = createDb(getDatabaseUrl());
  try {
    const userResult = await verifyDb.$client.query<{
      id: string;
      email: string | null;
      name: string | null;
      image_url: string | null;
      deleted_at: Date | null;
    }>(
      "select id, email, name, image_url, deleted_at from skateshop.users where id = $1",
      [tempUser.id],
    );
    const [row] = userResult.rows;
    expect(row).toBeDefined();
    expect(row?.email).toBeNull();
    expect(row?.name).toBeNull();
    expect(row?.image_url).toBeNull();
    expect(row?.deleted_at).not.toBeNull();

    const storeResult = await verifyDb.$client.query<{ owner_id: string }>(
      "select owner_id from skateshop.stores where slug = $1",
      [tempSlug],
    );
    expect(storeResult.rows[0]?.owner_id).toBe(tempUser.id);
  } finally {
    await verifyDb.$client.end();
  }
});
