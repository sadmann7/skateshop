import { expect, type Locator, test } from "@playwright/test";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "high-contrast-style-e2e";
const dashboard = getPlatformUrl(`/dashboard/${slug}`);

test.beforeAll(async () => {
  await createStoreWithProduct(slug, await getOwnerId(), ["en", "es"]);
});

test.afterAll(async () => {
  await removeStore(slug);
});

test.beforeEach(async ({ page }) => {
  await signInAsOwner(page, await getOwnerId());
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`High Contrast shows the accent colors and the chosen style and accent on a ${colorScheme} page`, async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: "active", colorScheme });
    await page.goto(`${dashboard}/storefront`, { waitUntil: "networkidle" });

    const accents = page.getByRole("radiogroup", { name: "Accent" });
    const blue = accents.locator("label").nth(2);
    await expect(blue).toHaveCSS("background-color", "rgb(20, 71, 230)");
    const unchosen = await getShadow(blue);
    await blue.click();
    await expect.poll(() => getShadow(blue)).not.toBe(unchosen);

    const chosenDot = page
      .getByRole("radio", { name: /^Plain/ })
      .locator("span span");
    const [dot, background] = await chosenDot.evaluate((node) => [
      getComputedStyle(node).backgroundColor,
      getComputedStyle(document.body).backgroundColor,
    ]);
    expect(dot).not.toBe(background);
  });
}

function getShadow(control: Locator) {
  return control.evaluate((node) => getComputedStyle(node).boxShadow);
}
