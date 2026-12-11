import { expect, type Page, test } from "@playwright/test";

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
