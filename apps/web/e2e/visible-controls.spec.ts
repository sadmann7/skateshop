import { expect, type Locator, test } from "@playwright/test";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "visible-controls-e2e";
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

for (const path of ["navigation", "pages/new", "blog/new"]) {
  test(`the bottom bar never covers the focused field in storefront/${path} on a phone`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 568 });
    await page.goto(`${dashboard}/storefront/${path}`, {
      waitUntil: "networkidle",
    });
    const save = page.getByRole("button", { name: /^(Publish|Save)$/ }).last();
    const barTop = await save.evaluate(
      (button) => button.parentElement!.getBoundingClientRect().top,
    );
    const fields = page.locator(
      ":is(input, textarea, button:enabled):not(.sticky *, #next-logo):visible",
    );
    const covered: string[] = [];
    for (const field of await fields.all()) {
      await field.evaluate((node) => {
        const { bottom } = node.getBoundingClientRect();
        scrollBy(0, bottom - innerHeight + 4);
        node.focus();
      });
      const box = (await field.boundingBox())!;
      if (box.y + box.height > barTop - 3) {
        covered.push(await field.evaluate((node) => node.outerHTML));
      }
    }
    expect(covered).toEqual([]);
  });
}

test("the sidebar's account menu and last link fit a 600px high window", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto(`${dashboard}/orders`, { waitUntil: "networkidle" });
  const sidebar = page.getByRole("complementary").first();
  const account = sidebar.getByRole("button").last();
  await expect(account).toBeInViewport({ ratio: 1 });
  const settings = sidebar.getByRole("link", { name: "Settings" });
  await settings.focus();
  const settingsBox = (await settings.boundingBox())!;
  const accountBox = (await account.boundingBox())!;
  expect(settingsBox.y + settingsBox.height).toBeLessThanOrEqual(accountBox.y);
});

function getShadow(control: Locator) {
  return control.evaluate((node) => getComputedStyle(node).boxShadow);
}

test("a language switch with an error still shows its focus", async ({
  page,
}) => {
  await page.goto(`${dashboard}/settings/general`, {
    waitUntil: "networkidle",
  });
  const spanish = page.getByRole("switch", { name: "Español" });
  await spanish.click();
  await page
    .locator('input[name="defaultLocale"]')
    .evaluate((input: HTMLInputElement) => (input.value = "xx"));
  await page.keyboard.press("ControlOrMeta+s");
  const invalid = page.locator('[role="switch"][aria-invalid="true"]');
  await expect(invalid).toBeFocused();
  await page.addStyleTag({ content: "* { transition: none !important }" });
  await page.keyboard.press("Tab");
  const withoutFocus = await getShadow(invalid);
  await page.keyboard.press("Shift+Tab");
  await expect(invalid).toBeFocused();
  await expect.poll(() => getShadow(invalid)).not.toBe(withoutFocus);
});
