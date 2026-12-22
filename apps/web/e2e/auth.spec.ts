import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, type Page, test } from "@playwright/test";

import {
  createDevClerk,
  deleteUserByEmail,
  getRunUserEmail,
} from "./clerk-test-users";
import { getPlatformUrl } from "./helpers";

// Clerk development instances accept 424242 for any +clerk_test address.
const testCode = "424242";
const ownerEmail = "skateshop-auth-e2e+clerk_test@example.com";
const ownerPassword = "Kickflip-Ollie-2026!";

const clerk = createDevClerk();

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
  await deleteUserByEmail(clerk, getRunUserEmail("sign-up"));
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
  await page.waitForURL(/\/dashboard\/new\?name=/);
  await expect(page.getByLabel("Store name")).toHaveValue("Fern & Clay");
  await expect(page.getByLabel("Subdomain")).toHaveValue("fern-clay");
});

test("an empty or malformed email gets the form's own error", async ({
  page,
}) => {
  await page.goto(getPlatformUrl("/sign-in"));
  const email = page.getByLabel("Email address");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("Fill in this field.")).toBeVisible();
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute("aria-invalid", "true");

  await enterEmail(page, "not-an-email");
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await expect(page).toHaveURL(getPlatformUrl("/sign-in"));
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

  await enterCode(page, "123");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("Enter the full code.")).toBeVisible();
  await page.getByLabel("Verification code").clear();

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

test("signs up, verifies the email and lands on the new store page with the name from the landing page", async ({
  page,
}) => {
  await page.goto(getPlatformUrl("/"));
  await page.getByLabel("Name your store").fill("Fern & Clay");
  await page
    .getByRole("main")
    .getByRole("link", { name: "Create my store" })
    .click();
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

  await page.getByLabel("Email address").fill(getRunUserEmail("sign-up"));
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Verify your email" }),
  ).toBeVisible();

  await enterCode(page, "111111");
  await expect(page.getByText("That code is incorrect.")).toBeVisible();
  await page.getByLabel("Verification code").clear();
  await enterCode(page, testCode);
  await page.waitForURL(/\/dashboard\/new\?name=/);
  await expect(page.getByLabel("Store name")).toHaveValue("Fern & Clay");
  await expect(page.getByLabel("Subdomain")).toHaveValue("fern-clay");
});

async function failClerkRequest(
  page: Page,
  path: RegExp,
  status: number,
  error: { code: string; message: string; long_message: string },
) {
  await page.route(path, (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status,
          contentType: "application/json",
          body: JSON.stringify({ errors: [{ ...error, meta: {} }] }),
        })
      : route.fallback(),
  );
}

async function startSignUp(page: Page, email: string) {
  await page.goto(getPlatformUrl("/sign-up"));
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(ownerPassword);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
}

test("shows Clerk's own message for a sign-up error the form doesn't map", async ({
  page,
}) => {
  await failClerkRequest(page, /\/v1\/client\/sign_ups(\?|$)/, 422, {
    code: "sign_up_mystery",
    message: "Sign-up refused",
    long_message: "Sign-ups from this network need approval first.",
  });
  await startSignUp(page, getRunUserEmail("unmapped"));
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Sign-ups from this network need approval first." }),
  ).toBeVisible();
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
});

test("says in our words when the instance can't take new users", async ({
  page,
}) => {
  await failClerkRequest(
    page,
    /\/v1\/client\/sign_ups\/[^/]+\/attempt_verification/,
    403,
    {
      code: "user_quota_exceeded",
      message: "User quota exceeded",
      long_message: "You have reached your limit of 500 users.",
    },
  );
  await startSignUp(page, getRunUserEmail("quota"));
  await expect(
    page.getByRole("heading", { name: "Verify your email" }),
  ).toBeVisible();
  await enterCode(page, testCode);
  await expect(
    page.getByRole("alert").filter({
      hasText: "New accounts can't be created right now. Try again later.",
    }),
  ).toBeVisible();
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
