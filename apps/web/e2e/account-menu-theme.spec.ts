import { expect, test } from "@playwright/test";
import { placeholderOwnerId } from "@skateshop/db/seed";

import {
  getOwnerId,
  getPlatformUrl,
  setDemoStoreOwner,
  signInAsOwner,
} from "./helpers";

const store = "rayo";

test.use({ colorScheme: "light" });

test.afterAll(async () => {
  await setDemoStoreOwner(store, placeholderOwnerId);
});

test("the account menu switches the theme from one row and stays open", async ({
  page,
}) => {
  const ownerId = await getOwnerId();
  await setDemoStoreOwner(store, ownerId);
  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${store}`));

  const html = page.locator("html");
  const menu = page.getByRole("menu");
  const theme = menu.getByRole("group", { name: "Theme" });
  const option = (name: string) =>
    theme.getByRole("menuitemradio", { name, exact: true });

  await page
    .getByRole("button", { name: /skateshop-e2e/ })
    .last()
    .click();
  await expect(theme.getByRole("menuitemradio")).toHaveCount(3);
  await expect(option("System")).toHaveAttribute("aria-checked", "true");
  await expect
    .poll(async () => {
      const rows = new Set<number>();
      for (const name of ["Light", "Dark", "System"]) {
        const box = await option(name).boundingBox();
        rows.add(Math.round(box?.y ?? -1));
      }
      return rows.size;
    })
    .toBe(1);

  const background = (name: string) =>
    option(name).evaluate((node) => getComputedStyle(node).backgroundColor);
  const checkedFill = await background("System");
  await option("Light").hover();
  await expect(option("Light")).toHaveAttribute("data-highlighted");
  await expect.poll(() => background("Light")).toBe(await background("Dark"));
  await option("System").hover();
  await expect(option("System")).toHaveAttribute("data-highlighted");
  await expect.poll(() => background("System")).toBe(checkedFill);

  await option("Dark").click();
  await expect(html).toHaveClass(/\bdark\b/);
  await expect(option("Dark")).toHaveAttribute("aria-checked", "true");
  await expect(option("System")).toHaveAttribute("aria-checked", "false");
  await expect(menu).toBeVisible();

  await option("Light").focus();
  await page.keyboard.press("Enter");
  await expect(html).toHaveClass(/\blight\b/);
  await expect(option("Light")).toHaveAttribute("aria-checked", "true");
  await expect(menu).toBeVisible();

  await page.keyboard.press("ArrowDown");
  await expect(option("Dark")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(option("System")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(option("System")).toHaveAttribute("aria-checked", "true");
  await expect(menu).toBeVisible();
});
