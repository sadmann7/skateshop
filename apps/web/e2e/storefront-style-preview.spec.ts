import { expect, type Frame, type Page, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  getStoreSubdomainUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "style-preview-e2e";
const colorModes = ["system", "light", "dark"] as const;

function getThemeSlug(colorMode: (typeof colorModes)[number]) {
  return `style-theme-${colorMode}-e2e`;
}

test.beforeAll(async () => {
  const ownerId = await getOwnerId();
  await createStoreWithProduct(slug, ownerId, ["en", "es"]);
  const db = createDb(getDatabaseUrl());
  try {
    for (const colorMode of colorModes) {
      const themeSlug = getThemeSlug(colorMode);
      await createStoreWithProduct(themeSlug, ownerId, ["en"]);
      await db.$client.query(
        "update skateshop.stores set color_mode = $1 where slug = $2",
        [colorMode, themeSlug],
      );
    }
  } finally {
    await db.$client.end();
  }
});

test.afterAll(async () => {
  await removeStore(slug);
  for (const colorMode of colorModes) {
    await removeStore(getThemeSlug(colorMode));
  }
});

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    if (message.text().startsWith("Failed to load resource")) return;
    errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

async function getNextIssueCount(frame: Frame) {
  return frame.evaluate(() => {
    const badge = document
      .querySelector("nextjs-portal")
      ?.shadowRoot?.querySelector('[aria-label="Open issues overlay"]');
    return Number(badge?.textContent?.match(/\d+/)?.[0] ?? 0);
  });
}

function getStoreFrame(page: Page) {
  const frame = page.frames().find((item) => item.url().includes(`/s/${slug}`));
  if (!frame) throw new Error("The store preview frame did not load.");
  return frame;
}

function choose(page: Page, group: string, name: string) {
  return page
    .getByRole("radiogroup", { name: `Preview ${group}` })
    .getByRole("radio", { name })
    .click();
}

async function expectCleanPreview(page: Page, errors: string[]) {
  const preview = page.frameLocator('iframe[title="Store preview"]');
  await expect(preview.locator("html[data-surface=store]")).toBeAttached();
  await expect(preview.locator("main")).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(await getNextIssueCount(getStoreFrame(page))).toBe(0);
  expect(errors).toEqual([]);
}

test("the style preview switches theme, size and language without errors", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors = collectErrors(page);

  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl(`/dashboard/${slug}/storefront`));
  await expectCleanPreview(page, errors);

  const html = page
    .frameLocator('iframe[title="Store preview"]')
    .locator("html");
  await choose(page, "theme", "Dark");
  await expect(html).toHaveClass(/\bdark\b/);
  await expectCleanPreview(page, errors);

  await choose(page, "size", "Phone");
  await expectCleanPreview(page, errors);

  await choose(page, "language", "ES");
  await expect(html).toHaveAttribute("lang", "es");
  await expect(html).toHaveClass(/\bdark\b/);
  await expectCleanPreview(page, errors);

  await choose(page, "theme", "Light");
  await expect(html).toHaveClass(/\blight\b/);
  await choose(page, "size", "Desktop");
  await choose(page, "language", "EN");
  await expect(html).toHaveAttribute("lang", "en");
  await expect(html).toHaveClass(/\blight\b/);
  await expectCleanPreview(page, errors);

  await getStoreFrame(page).goto(getPlatformUrl(`/s/${slug}/no-such-product`));
  await expectCleanPreview(page, errors);
});

const firstLoadCases = [
  { colorMode: "system", scheme: "light", theme: "light" },
  { colorMode: "system", scheme: "dark", theme: "dark" },
  { colorMode: "dark", scheme: "light", theme: "dark" },
  { colorMode: "light", scheme: "dark", theme: "light" },
] as const;

for (const { colorMode, scheme, theme } of firstLoadCases) {
  test(`a ${colorMode} store on a ${scheme} system paints ${theme} from the first frame`, async ({
    browser,
  }) => {
    const themeSlug = getThemeSlug(colorMode);
    const context = await browser.newContext({ colorScheme: scheme });
    await context.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        const root = document.documentElement;
        root.dataset.firstPaint = `${root.className} ${root.style.colorScheme}`;
      });
    });
    const page = await context.newPage();
    const errors = collectErrors(page);

    for (const path of ["", "/no-such-product"]) {
      await page.goto(getStoreSubdomainUrl(themeSlug, path));
      const html = page.locator("html");
      if (!path) {
        await expect(html).toHaveAttribute(
          "data-first-paint",
          new RegExp(`\\b${theme}\\b.* ${theme}$`),
        );
      }
      await expect(page.locator("main")).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expect(html).toHaveClass(new RegExp(`\\b${theme}\\b`));
      expect(await getNextIssueCount(page.mainFrame())).toBe(0);
    }
    expect(errors).toEqual([]);
    await context.close();
  });
}
