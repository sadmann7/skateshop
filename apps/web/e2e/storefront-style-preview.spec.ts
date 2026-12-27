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
  await createStoreWithProduct(slug, ownerId, ["en", "es", "ar"]);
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

function chooseSize(page: Page, name: "Desktop" | "Phone") {
  return page
    .getByRole("radiogroup", { name: "Preview size" })
    .getByRole("radio", { name })
    .click();
}

async function setDarkPreview(page: Page, isDark: boolean) {
  const toggle = page.getByRole("button", { name: "Dark preview" });
  if ((await toggle.getAttribute("aria-pressed")) !== String(isDark)) {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute("aria-pressed", String(isDark));
}

async function chooseLanguage(page: Page, name: string) {
  await page.getByRole("combobox", { name: "Preview language" }).click();
  await page.getByRole("option", { name }).click();
  await expect(
    page.getByRole("combobox", { name: "Preview language" }),
  ).toHaveText(name);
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
  await expect(
    page.getByRole("radiogroup", { name: "Appearance" }),
  ).toBeVisible();

  const html = page
    .frameLocator('iframe[title="Store preview"]')
    .locator("html");
  await setDarkPreview(page, true);
  await expect(html).toHaveClass(/\bdark\b/);
  await expectCleanPreview(page, errors);

  await chooseSize(page, "Phone");
  await expectCleanPreview(page, errors);

  await chooseLanguage(page, "Español");
  await expect(html).toHaveAttribute("lang", "es");
  await expect(html).toHaveClass(/\bdark\b/);
  await expectCleanPreview(page, errors);

  await chooseLanguage(page, "العربية");
  await expect(html).toHaveAttribute("lang", "ar");
  await expect(html).toHaveAttribute("dir", "rtl");
  await expectCleanPreview(page, errors);

  await page.getByRole("combobox", { name: "Preview language" }).click();
  await expect(page.getByRole("option")).toHaveText([
    "English",
    "Español",
    "العربية",
  ]);
  await page.keyboard.press("Escape");

  await setDarkPreview(page, false);
  await expect(html).toHaveClass(/\blight\b/);
  await chooseSize(page, "Desktop");
  await chooseLanguage(page, "English");
  await expect(html).toHaveAttribute("lang", "en");
  await expect(html).toHaveClass(/\blight\b/);
  await expectCleanPreview(page, errors);

  await getStoreFrame(page).goto(getPlatformUrl(`/s/${slug}/no-such-product`));
  await expectCleanPreview(page, errors);
});

test("an accent picked in the editor keeps faded text readable in the preview", async ({
  page,
}) => {
  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl(`/dashboard/${slug}/storefront`));

  await page.getByLabel("Custom color hex").fill("#008236");
  await page.getByRole("combobox", { name: "Strength" }).click();
  await page.getByRole("option", { name: /^Bold/ }).click();

  const html = page
    .frameLocator('iframe[title="Store preview"]')
    .locator("html");
  await expect(html).toHaveCSS("--s-cover-body", "#F0F8F3");
  await expect(html).toHaveCSS("--s-header-soft", "#F0F8F3");
});

test("the style preview keeps the page on screen while a language loads", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl(`/dashboard/${slug}/storefront`));
  const html = page
    .frameLocator('iframe[title="Store preview"]')
    .locator("html");
  await expect(html).toHaveAttribute("data-surface", "store");
  await setDarkPreview(page, true);
  await expect(html).toHaveClass(/\bdark\b/);
  await page.waitForFunction(() =>
    document
      .querySelector<HTMLIFrameElement>('iframe[title="Store preview"]')
      ?.contentDocument?.getAnimations()
      .every((animation) => animation.constructor.name !== "CSSTransition"),
  );

  await page.evaluate(() => {
    const flashes: string[] = [];
    const loading = { frames: 0 };
    Object.assign(window, { previewFlashes: flashes, previewLoading: loading });
    function check() {
      if (document.querySelector('iframe[title="Loading store preview"]')) {
        loading.frames++;
      }
      const frame = document.querySelector<HTMLIFrameElement>(
        'iframe[title="Store preview"]',
      );
      const root = frame?.contentDocument?.documentElement;
      const isPainted =
        root?.dataset.surface === "store" &&
        root.classList.contains("dark") &&
        Boolean(frame?.contentDocument?.body?.childElementCount);
      const isFading = frame?.contentDocument
        ?.getAnimations()
        .some(
          (animation) =>
            animation.constructor.name === "CSSTransition" &&
            !(animation.effect as KeyframeEffect | null)?.target?.matches(
              ":hover",
            ),
        );
      if (!isPainted) flashes.push(frame?.contentDocument?.URL ?? "none");
      if (isFading) flashes.push("transition");
      requestAnimationFrame(check);
    }
    requestAnimationFrame(check);
  });

  await chooseLanguage(page, "Español");
  await expect(html).toHaveAttribute("lang", "es");
  await page.waitForTimeout(500);
  const { flashes, loadingFrames } = await page.evaluate(() => {
    const sampled = window as unknown as {
      previewFlashes: string[];
      previewLoading: { frames: number };
    };
    return {
      flashes: sampled.previewFlashes,
      loadingFrames: sampled.previewLoading.frames,
    };
  });
  expect(loadingFrames).toBeGreaterThan(0);
  expect(flashes).toEqual([]);

  const store = page.frameLocator('iframe[title="Store preview"]');
  await store.getByRole("button", { name: /español/i }).click();
  await store.getByRole("menuitemradio", { name: /english/i }).click();
  await expect(html).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("combobox", { name: "Preview language" }),
  ).toHaveText("English");
  await chooseLanguage(page, "Español");
  await expect(html).toHaveAttribute("lang", "es");
});

test("the style preview of a system store follows the viewer's color scheme", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ colorScheme: "dark" });
  const page = await context.newPage();
  await signInAsOwner(page, await getOwnerId());
  await page.goto(
    getPlatformUrl(`/dashboard/${getThemeSlug("system")}/storefront`),
  );
  const html = page
    .frameLocator('iframe[title="Store preview"]')
    .locator("html");
  const toggle = page.getByRole("button", { name: "Dark preview" });

  await expect(html).toHaveAttribute("data-surface", "store");
  await expect
    .poll(() => html.evaluate((root) => root.ownerDocument.readyState))
    .toBe("complete");
  await expect(html).toHaveClass(/\bdark\b/);
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await html.evaluate((root) => root.setAttribute("data-e2e-loaded", ""));

  await page.emulateMedia({ colorScheme: "light" });
  await expect(html).toHaveClass(/\blight\b/);
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(html).toHaveClass(/\bdark\b/);
  await expect(html).toHaveAttribute("data-e2e-loaded", "");
  await context.close();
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
    const page = await context.newPage();
    const html = page.locator("html");

    await page.route("**/_next/static/**", (route) => route.abort());
    await page.goto(getStoreSubdomainUrl(themeSlug));
    await expect(html).toHaveClass(new RegExp(`\\b${theme}\\b`));
    expect(await html.evaluate((root) => root.style.colorScheme)).toBe(theme);
    await page.unrouteAll();

    const errors = collectErrors(page);
    for (const path of ["", "/no-such-product"]) {
      await page.goto(getStoreSubdomainUrl(themeSlug, path));
      await expect(page.locator("main")).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expect(html).toHaveClass(new RegExp(`\\b${theme}\\b`));
      expect(await getNextIssueCount(page.mainFrame())).toBe(0);
    }
    expect(errors).toEqual([]);
    await context.close();
  });
}

test("Escape closes the phone preview from inside the store page", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl(`/dashboard/${slug}/storefront`));
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Preview" });
  const store = page.frameLocator('iframe[title="Store preview"]');
  await expect(store.locator("html")).toHaveAttribute("data-surface", "store");

  await store.getByRole("button", { name: "Search" }).click();
  const search = store.getByRole("dialog");
  await expect(search).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(search).toBeHidden();
  await expect(dialog).toBeVisible();

  await store.locator("main").click({ position: { x: 4, y: 4 } });
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await context.close();
});
