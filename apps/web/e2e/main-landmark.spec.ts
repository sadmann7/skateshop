import { expect, type Page, test } from "@playwright/test";

import { connectDemoStore } from "./helpers";

test.beforeAll(async () => {
  await connectDemoStore();
});

async function expectOneMain(page: Page) {
  await expect(page.locator("main:not([hidden])")).toHaveCount(1);
  await expect(page.locator("#main-content")).toHaveCount(1);
  await expect(page.locator("#main-content")).toBeVisible();
}

test("moving between store pages leaves one main landmark", async ({
  page,
}) => {
  await page.goto("/s/kickflip");
  await expectOneMain(page);

  await page
    .getByRole("link", { name: /^Classic Deck/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/s\/kickflip\/classic-deck$/);
  await expect(page.locator("main")).toHaveCount(2);
  await expectOneMain(page);

  await page.goBack();
  await expect(page).toHaveURL(/\/s\/kickflip$/);
  await expectOneMain(page);
});

test("leaving a cart with items leaves one main landmark", async ({ page }) => {
  await page.goto("/s/kickflip/classic-deck");
  await page.getByRole("radio", { name: '8.0"' }).check();
  await page.getByRole("button", { name: "Add to cart", exact: true }).click();
  await expect(
    page
      .getByRole("dialog", { name: "Your cart" })
      .getByRole("status")
      .filter({ hasText: "Added to your cart." }),
  ).toBeVisible();

  await page.goto("/s/kickflip/cart");
  await expect(page.getByRole("heading", { name: "Your cart" })).toBeVisible();
  await expectOneMain(page);

  await page
    .getByRole("banner")
    .getByRole("link", { name: "Kickflip Supply" })
    .click();
  await expect(page).toHaveURL(/\/s\/kickflip$/);
  await expectOneMain(page);
});
