import { expect, test } from "@playwright/test";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "settings-summary-e2e";

test.beforeAll(async () => {
  await createStoreWithProduct(slug, await getOwnerId(), ["en", "es"]);
});

test.afterAll(async () => {
  await removeStore(slug);
});

test("the store summary stays in view beside settings on wide screens and stacks on narrow ones", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl(`/dashboard/${slug}/settings`));

  const summary = page.getByRole("complementary", { name: "Store" });
  await expect(summary.getByText("Languages")).toBeVisible();

  await page.mouse.wheel(0, 1600);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(1000);
  await expect(summary.getByText("Languages")).toBeInViewport();
  const box = await summary.boundingBox();
  expect(box?.y).toBe(28);

  await page.setViewportSize({ width: 390, height: 800 });
  await page.evaluate(() => window.scrollTo(0, 0));
  const form = page.locator("form").first();
  const formBox = await form.boundingBox();
  const stackedBox = await summary.boundingBox();
  expect(stackedBox!.y).toBeGreaterThan(formBox!.y + formBox!.height);
  await page.mouse.wheel(0, 400);
  await expect
    .poll(async () => (await summary.boundingBox())!.y)
    .toBeLessThan(stackedBox!.y);
});
