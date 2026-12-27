import { expect, type Page, test } from "@playwright/test";

import {
  createStoreWithProduct,
  getE2ePort,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "names-headings-e2e";
let productId = "";

test.beforeAll(async () => {
  ({ productId } = await createStoreWithProduct(slug, await getOwnerId(), [
    "en",
  ]));
});

test.afterAll(async () => {
  await removeStore(slug);
});

function getHeadingLevels(page: Page) {
  return page
    .getByRole("heading")
    .evaluateAll((headings) =>
      headings.map((heading) => Number(heading.tagName.slice(1))),
    );
}

test("an owner's screens have an orderly outline and spoken names that match the text", async ({
  page,
}) => {
  await signInAsOwner(page, await getOwnerId());

  await page.goto(getPlatformUrl(`/dashboard/${slug}/reviews`));
  await expect(
    page.getByRole("heading", { level: 2, name: "No reviews yet" }),
  ).toBeVisible();
  expect(await getHeadingLevels(page)).toEqual([1, 2]);
  await expect(
    page.getByRole("button", {
      name: `Translation Test ${slug}.localhost:${getE2ePort()}, switch store`,
    }),
  ).toBeVisible();

  await page.goto(getPlatformUrl(`/dashboard/${slug}/storefront`));
  await expect(
    page.getByRole("heading", { level: 2, name: "Accent" }),
  ).toBeVisible();

  await page.goto(getPlatformUrl(`/dashboard/${slug}/products/${productId}`));
  await expect(
    page.getByRole("group", { name: "Variant 1, Original" }),
  ).toBeVisible();
  await expect(page.locator("ol > li[role=group]")).toHaveCount(0);

  await page.goto(getPlatformUrl("/account"));
  const summary = page.getByRole("complementary", { name: "Account summary" });
  await expect(summary.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(summary.locator("dl button")).toHaveCount(0);
});
