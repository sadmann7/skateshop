import { createClerkClient } from "@clerk/backend";
import { expect, type Page, test } from "@playwright/test";
import { placeholderOwnerId } from "@skateshop/db/seed";

import { connectDemoStore, getPlatformUrl, setDemoStoreOwner } from "./helpers";

const store = "kickflip";
const ownerEmail = "skateshop-e2e+clerk_test@example.com";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function getOwnerId() {
  const clerk = createClerkClient({
    secretKey: process.env.CLERK_SECRET_KEY,
  });
  const { data: users } = await clerk.users.getUserList({
    emailAddress: [ownerEmail],
  });
  const owner =
    users[0] ??
    (await clerk.users.createUser({
      emailAddress: [ownerEmail],
      skipPasswordRequirement: true,
    }));
  return owner.id;
}

async function signInAsOwner(page: Page, ownerId: string) {
  const clerk = createClerkClient({
    secretKey: process.env.CLERK_SECRET_KEY,
  });
  const { token } = await clerk.signInTokens.createSignInToken({
    userId: ownerId,
    expiresInSeconds: 300,
  });
  await page.goto(getPlatformUrl(`/sign-in?__clerk_ticket=${token}`));
  await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"));
}

test.afterAll(async () => {
  await setDemoStoreOwner(store, placeholderOwnerId);
});

test("payments shows the store's status and payouts on a phone without shifting", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await connectDemoStore();
  const ownerId = await getOwnerId();
  await setDemoStoreOwner(store, ownerId);

  await page.addInitScript(() => {
    const shifts = { total: 0 };
    Object.assign(window, { __layoutShifts: shifts });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[]) {
        if (!entry.hadRecentInput) shifts.total += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });

  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${store}/payments`));

  await expect(
    page.getByRole("region", { name: "Payments status" }),
  ).toContainText(/Taking payments|Payouts are paused/);
  await expect(
    page.getByRole("heading", { level: 2, name: "Payouts", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Open Stripe dashboard/ }).last(),
  ).toHaveAttribute("href", /^https:\/\/dashboard\.stripe\.com\/acct_/);

  await page.waitForTimeout(4_000);
  const layoutShift = await page.evaluate(
    () =>
      (window as unknown as { __layoutShifts: { total: number } })
        .__layoutShifts.total,
  );
  expect(layoutShift).toBeLessThan(0.1);
});
