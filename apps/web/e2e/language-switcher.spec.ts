import { expect, test } from "@playwright/test";

import { createSingleLanguageStore } from "./helpers";

test("switching language keeps the product and the query", async ({ page }) => {
  await page.goto("/s/kickflip/classic-deck?sort=price");
  const trigger = page
    .getByRole("banner")
    .getByRole("button", { name: "Language: English" });

  await trigger.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu");
  await expect(
    menu.getByRole("menuitemradio", { name: "English" }),
  ).toHaveAttribute("aria-checked", "true");
  await expect(menu.locator('[lang="es"]')).toHaveText("español");

  await page.keyboard.press("ArrowDown");
  await expect(
    menu.getByRole("menuitemradio", { name: "español" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/s\/kickflip\/es\/tabla-clasica\?sort=price$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(
    page.getByRole("banner").getByRole("button", { name: "Idioma: español" }),
  ).toBeVisible();
});

test("an Arabic page lays the switcher out right to left", async ({ page }) => {
  await page.goto("/s/rayo");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  await page
    .getByRole("banner")
    .getByRole("button", { name: "اللغة: العربية" })
    .click();
  await page.getByRole("menuitemradio", { name: "English" }).click();

  await expect(page).toHaveURL(/\/s\/rayo\/en$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("a store with one language has no switcher", async ({ page }) => {
  const slug = await createSingleLanguageStore();
  await page.goto(`/s/${slug}`);
  await expect(
    page.getByRole("heading", { level: 2, name: "Everything in the shop" }),
  ).toBeVisible();
  await expect(page.locator('[data-slot="menu-radio-item"]')).toHaveCount(0);
  await expect(
    page.getByRole("banner").getByRole("button", { name: /^Language/ }),
  ).toHaveCount(0);
});
