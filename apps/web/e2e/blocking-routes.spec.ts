import { createClerkClient } from "@clerk/backend";
import { expect, type Page, test } from "@playwright/test";
import { placeholderOwnerId } from "@skateshop/db/seed";

import { getPlatformUrl, setDemoStoreOwner } from "./helpers";

const ownerEmail = "skateshop-e2e+clerk_test@example.com";
const blockingRoute =
  /^Error: Route "([^"]+)": (Next\.js encountered|Could not validate `instant`)/;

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

test.afterAll(async () => {
  await setDemoStoreOwner("kickflip", placeholderOwnerId);
});

test("dashboard and store routes render without blocking route errors", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const ownerId = await getOwnerId();
  const { productId } = await setDemoStoreOwner("kickflip", ownerId);

  const blockedRoutes = new Set<string>();
  page.on("console", (message) => {
    const match = message.text().match(blockingRoute);
    if (message.type() === "error" && match?.[1]) blockedRoutes.add(match[1]);
  });

  await signInAsOwner(page, ownerId);
  for (const path of [
    "/",
    "/dashboard",
    "/dashboard/new",
    "/dashboard/kickflip",
    "/dashboard/kickflip/orders",
    "/dashboard/kickflip/orders/00000000-0000-4000-8000-000000000000",
    "/dashboard/kickflip/products",
    "/dashboard/kickflip/products/new",
    `/dashboard/kickflip/products/${productId}`,
    "/dashboard/kickflip/payments",
    "/dashboard/kickflip/settings",
    "/dashboard/kickflip/shipping",
    "/s/kickflip",
    "/s/kickflip/classic-deck",
    "/s/kickflip/cart",
    "/s/kickflip/checkout?session_id=cs_test_e2e_missing",
  ]) {
    const response = await page.goto(getPlatformUrl(path), {
      waitUntil: "networkidle",
    });
    expect(response?.status(), path).toBeLessThan(500);
    await page.waitForTimeout(2_000);
  }

  expect([...blockedRoutes].sort()).toEqual([]);
});
