import { expect, type Page, test } from "@playwright/test";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "accent-swatches-e2e";

test.beforeAll(async () => {
  await createStoreWithProduct(slug, await getOwnerId(), ["en"]);
});

test.afterAll(async () => {
  await removeStore(slug);
});

async function pickYellow(page: Page) {
  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl(`/dashboard/${slug}/storefront`));
  await page.getByRole("radio", { name: /^Yellow/ }).click();
  await page.keyboard.press("Tab");
  const swatches = page.getByRole("radiogroup", { name: "Accent" });
  return {
    chosen: swatches.locator("label").nth(1),
    other: swatches.locator("label").nth(2),
  };
}

function getShadow(node: Element) {
  return getComputedStyle(node).boxShadow;
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`the chosen accent and style have their own outline in the ${colorScheme} theme`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    const { chosen, other } = await pickYellow(page);
    expect(await chosen.evaluate(getShadow)).not.toBe(
      await other.evaluate(getShadow),
    );

    const styles = page.getByRole("radiogroup", { name: "Style" });
    expect(await styles.locator("label").nth(0).evaluate(getShadow)).not.toBe(
      await styles.locator("label").nth(1).evaluate(getShadow),
    );
  });
}

test("a preset is the same color in the picker, the preview and the store", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  const { chosen } = await pickYellow(page);
  const preview = page
    .frameLocator('iframe[title="Store preview"]')
    .locator("html");
  await expect(chosen).toHaveCSS("background-color", "rgb(240, 177, 0)");
  await expect(preview).toHaveCSS("--store-accent", "#F0B100");

  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Published")).toBeVisible();
  await page.goto(getPlatformUrl(`/s/${slug}`));
  const store = page.locator("html");
  await expect(store).toHaveCSS("--store-accent", "#F0B100");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(store).toHaveCSS("--store-accent", "#FDC700");
});

test.describe("in Windows High Contrast", () => {
  test.use({ contextOptions: { forcedColors: "active" } });

  test("accents keep their colors and the chosen one has a check", async ({
    page,
  }) => {
    const { chosen, other } = await pickYellow(page);
    await expect(chosen.locator("svg")).toBeVisible();
    await expect(other.locator("svg")).toBeHidden();
    await expect(chosen).toHaveCSS("background-color", "rgb(253, 199, 0)");
  });
});
