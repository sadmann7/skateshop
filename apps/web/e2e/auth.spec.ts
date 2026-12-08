import { createClerkClient } from "@clerk/backend";
import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, type Page, test } from "@playwright/test";

import { getPlatformUrl } from "./helpers";

// Clerk development instances accept 424242 for any +clerk_test address.
const testCode = "424242";
const ownerEmail = "skateshop-auth-e2e+clerk_test@example.com";
const ownerPassword = "Kickflip-Ollie-2026!";

const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
const createdUserIds: string[] = [];

test.beforeAll(async () => {
  const { data } = await clerk.users.getUserList({
    emailAddress: [ownerEmail],
  });
  const owner = data[0];
  if (owner) {
    await clerk.users.updateUser(owner.id, { password: ownerPassword });
  } else {
    await clerk.users.createUser({
      emailAddress: [ownerEmail],
      password: ownerPassword,
    });
  }
});

test.afterAll(async () => {
  for (const userId of createdUserIds) await clerk.users.deleteUser(userId);
});

test.beforeEach(async ({ page }) => {
  await setupClerkTestingToken({ page });
});

async function enterEmail(page: Page, email: string) {
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
}

async function enterCode(page: Page, code: string) {
  await page.getByLabel("Verification code").pressSequentially(code);
}

test("signs in with a password, passes the new device check and shows Clerk errors in our words", async ({
  page,
}) => {
  await page.goto(getPlatformUrl("/sign-in?redirect_url=/dashboard/new"));
  await expect(
    page.getByRole("heading", { name: "Sign in to skateshop" }),
  ).toBeVisible();

  await enterEmail(page, "nobody-here+clerk_test@example.com");
  await expect(page.getByText("No account uses this email.")).toBeVisible();
  await expect(page.getByLabel("Email address")).toHaveAttribute(
    "aria-invalid",
    "true",
  );

  await enterEmail(page, ownerEmail);
  await expect(
    page.getByRole("heading", { name: "Enter your password" }),
  ).toBeVisible();
  await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
  await page.getByLabel("Password", { exact: true }).fill("wrong-password-1");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByText(
      "That password is incorrect. Try again, or use another method.",
    ),
  ).toBeVisible();

  await page.getByLabel("Password", { exact: true }).fill(ownerPassword);
  await page.getByRole("button", { name: "Continue", exact: true }).click();

  // A password sign-in on a browser Clerk hasn't seen needs a device check.
  await expect(
    page.getByRole("heading", { name: "Confirm it's you" }),
  ).toBeVisible();
  await enterCode(page, "111111");
  await expect(page.getByText("That code is incorrect.")).toBeVisible();
  await page.getByLabel("Verification code").clear();
  await enterCode(page, testCode);
  await page.waitForURL(getPlatformUrl("/dashboard/new"));
});

test("signs in with an email code and rejects a wrong one", async ({
  page,
}) => {
  await page.goto(getPlatformUrl("/sign-in"));
  await enterEmail(page, ownerEmail);
  await page.getByRole("button", { name: "Use another method" }).click();
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();

  await enterCode(page, "111111");
  await expect(page.getByText("That code is incorrect.")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("wrong-code.png") });

  await page.getByRole("button", { name: "Use another method" }).click();
  await expect(
    page.getByRole("heading", { name: "Choose another method" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Email me a code" }).click();
  await enterCode(page, testCode);
  await page.waitForURL(getPlatformUrl("/dashboard"));
});

test("resets a forgotten password and signs in", async ({ page }) => {
  await page.goto(getPlatformUrl("/sign-in"));
  await enterEmail(page, ownerEmail);
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await expect(
    page.getByRole("heading", { name: "Reset your password" }),
  ).toBeVisible();
  await enterCode(page, testCode);

  await expect(
    page.getByRole("heading", { name: "Choose a new password" }),
  ).toBeVisible();
  await page.getByLabel("New password").fill("short");
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(page.getByText("This password is too short.")).toBeVisible();
  await expect(page.getByLabel("New password")).toHaveAttribute(
    "aria-invalid",
    "true",
  );

  await page.getByLabel("New password").fill(`${ownerPassword}-new`);
  await page.getByRole("button", { name: "Reset password" }).click();
  await page.waitForURL(getPlatformUrl("/dashboard"));
});

test("signs up, verifies the email and lands on the new store page", async ({
  page,
}) => {
  await page.goto(getPlatformUrl("/sign-up"));
  await expect(
    page.getByRole("heading", { name: "Create your account" }),
  ).toBeVisible();
  await expect(page.locator("#clerk-captcha")).toBeAttached();

  await page.getByLabel("Email address").fill(ownerEmail);
  await page.getByLabel("Password", { exact: true }).fill(ownerPassword);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByText("An account already uses this email."),
  ).toBeVisible();

  const email = `skateshop-auth-e2e-${Date.now()}+clerk_test@example.com`;
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Verify your email" }),
  ).toBeVisible();

  await enterCode(page, "111111");
  await expect(page.getByText("That code is incorrect.")).toBeVisible();
  await page.getByLabel("Verification code").clear();
  await enterCode(page, testCode);
  await page.waitForURL(getPlatformUrl("/dashboard/new"));

  const { data } = await clerk.users.getUserList({ emailAddress: [email] });
  createdUserIds.push(...data.map((user) => user.id));
});

test("sends the old combined sign-up path to the sign-up page", async ({
  page,
}) => {
  await page.goto(
    getPlatformUrl("/sign-in/create?redirect_url=%2Fdashboard%2Fnew"),
  );
  await page.waitForURL(
    getPlatformUrl("/sign-up?redirect_url=%2Fdashboard%2Fnew"),
  );
  await expect(
    page.getByRole("heading", { name: "Create your account" }),
  ).toBeVisible();
});
