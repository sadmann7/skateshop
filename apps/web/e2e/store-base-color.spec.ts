import { expect, type Page, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "base-color-e2e";
const savedColorsSql =
  "select accent_color from skateshop.stores where slug = $1";

test.beforeAll(async () => {
  await createStoreWithProduct(slug, await getOwnerId(), ["en"]);
});

test.afterAll(async () => {
  await removeStore(slug);
});

async function queryStore(sql: string, values: string[] = []) {
  const db = createDb(getDatabaseUrl());
  try {
    return (await db.$client.query(sql, [slug, ...values])).rows[0];
  } finally {
    await db.$client.end();
  }
}

async function openEditor(page: Page) {
  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl(`/dashboard/${slug}/storefront`));
  await expect(page.getByRole("radiogroup", { name: "Style" })).toBeVisible();
}

function getPreview(page: Page) {
  return page.frameLocator('iframe[title="Store preview"]').locator("html");
}

function getStoreColors(page: Page) {
  return page.locator("html").evaluate((html) => {
    const probe = document.createElement("div");
    probe.style.cssText = "background:var(--border);color:var(--store-accent)";
    html.append(probe);
    const { backgroundColor, color } = getComputedStyle(probe);
    probe.remove();
    return { backgroundColor, color };
  });
}

test("a published base color tones the store in light and dark", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openEditor(page);
  await page.getByRole("radio", { name: "Olive" }).click();
  await expect(getPreview(page)).toHaveCSS("--tone-950", "#0C0C09");
  await page.getByRole("button", { name: "Publish 1 change" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: /^Published$/ }),
  ).toBeVisible();
  expect(await queryStore(savedColorsSql)).toEqual({
    accent_color: "#1D1D16",
  });

  await page.reload();
  await expect(page.getByRole("radio", { name: "Olive" })).toBeChecked();
  await expect(page.getByLabel("Custom color hex")).toHaveValue("#1D1D16");

  for (const [colorScheme, backgroundColor, color] of [
    ["light", "rgb(232, 232, 227)", "rgb(29, 29, 22)"],
    ["dark", "rgb(43, 43, 34)", "rgb(232, 232, 227)"],
  ] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto(getPlatformUrl(`/s/${slug}`));
    expect(await getStoreColors(page)).toEqual({ backgroundColor, color });
  }

  await openEditor(page);
  await expect(getPreview(page)).toHaveCSS("--tone-950", "#0C0C09");
  const olive = page.getByRole("radio", { name: "Olive" });
  await page.getByLabel("Custom color hex").fill("#1D1D1");
  await expect(olive).not.toBeChecked();
  await olive.click();
  await expect(page.getByLabel("Custom color hex")).toHaveValue("#1D1D16");
  await page.getByRole("radio", { name: "None" }).click();
  await expect(getPreview(page)).toHaveCSS("--tone-950", "");
  await page.getByRole("button", { name: "Publish 1 change" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: /^Published$/ }),
  ).toBeVisible();
  expect(await queryStore(savedColorsSql)).toEqual({
    accent_color: null,
  });
});

for (const hex of ["#1447E6", "#18181B"]) {
  test(`a saved ${hex} stays a custom color`, async ({ page }) => {
    await queryStore(
      "update skateshop.stores set accent_color = $2 where slug = $1",
      [hex],
    );
    await openEditor(page);

    await expect(page.getByLabel("Custom color hex")).toHaveValue(hex);
    await expect(
      page.getByRole("radiogroup", { name: "Accent" }).getByRole("radio", {
        checked: true,
      }),
    ).toHaveCount(0);
    await expect(getPreview(page)).toHaveCSS("--store-accent", hex);
    await expect(page.getByRole("button", { name: /^Publish/ })).toBeDisabled();
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`High Contrast shows the base colors, the choices and focus on a ${colorScheme} page`, async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: "active", colorScheme });
    await openEditor(page);

    const olive = page.getByRole("radio", { name: "Olive" });
    const label = page.locator("label", { has: olive });
    const swatch = label.locator("span[aria-hidden]");
    await expect(swatch).toHaveCSS("background-image", /gradient/);
    await olive.click();
    await expect(swatch.locator("svg")).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowRight");
    await expect(label).toHaveCSS("outline-style", "solid");

    const [dot, background] = await page
      .getByRole("radio", { name: /^Plain/ })
      .locator("span span")
      .evaluate((node) => [
        getComputedStyle(node).backgroundColor,
        getComputedStyle(document.body).backgroundColor,
      ]);
    expect(dot).not.toBe(background);
  });
}

test("the chosen style stands out in the dark theme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openEditor(page);

  const styles = page.getByRole("radiogroup", { name: "Style" });
  const chosen = styles.locator("label", {
    has: page.getByRole("radio", { checked: true }),
  });
  const other = styles
    .locator("label", { has: page.getByRole("radio", { checked: false }) })
    .first();
  const ring = await other.evaluate(
    (label) => getComputedStyle(label).boxShadow,
  );
  await expect(chosen).not.toHaveCSS("box-shadow", ring);
});
