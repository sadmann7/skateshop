import { expect, test } from "@playwright/test";

import {
  createStoreWithProduct,
  getE2ePort,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";
import {
  createStreamHoldProxy,
  measureBox,
  waitForLayoutStable,
} from "./skeleton-measure";

const slug = "settings-pages-e2e";
const base = `/dashboard/${slug}/settings`;

test.beforeAll(async () => {
  await createStoreWithProduct(slug, await getOwnerId(), ["en", "es"]);
});

test.afterAll(async () => {
  await removeStore(slug);
});

test("old settings URLs redirect to the pages that replaced them", async ({
  request,
}) => {
  for (const [from, to, status] of [
    [base, `${base}/general`, 307],
    [`${base}/api-keys`, `${base}/developers/api-keys`, 308],
    [`${base}/webhooks`, `${base}/developers/webhooks`, 308],
    [
      `${base}/webhooks/00000000-0000-4000-8000-000000000000`,
      `${base}/developers/webhooks/00000000-0000-4000-8000-000000000000`,
      308,
    ],
  ] as const) {
    const response = await request.get(getPlatformUrl(from), {
      maxRedirects: 0,
    });
    expect(response.status(), from).toBe(status);
    expect(
      new URL(response.headers().location!, getPlatformUrl()).pathname,
      from,
    ).toBe(to);
  }
});

test("the settings nav marks the current page and old links land on it", async ({
  page,
}) => {
  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl(base));
  await expect(page).toHaveURL(getPlatformUrl(`${base}/general`));

  const nav = page.getByRole("navigation", { name: "Settings" });
  await expect(nav.getByRole("link", { name: "General" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Settings");

  await nav.getByRole("link", { name: "Developers" }).click();
  await expect(page).toHaveURL(getPlatformUrl(`${base}/developers`));
  await page.getByRole("link", { name: "API keys" }).click();
  await expect(page).toHaveURL(getPlatformUrl(`${base}/developers/api-keys`));
  await expect(nav.getByRole("link", { name: "Developers" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);

  await page.goto(getPlatformUrl(`${base}#policies`));
  await expect(page).toHaveURL(getPlatformUrl(`${base}/checkout#policies`));
  await expect(page.getByRole("heading", { name: "Policies" })).toBeVisible();
});

test("the store sidebar stays in place at the bottom of a settings page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl(`${base}/general`));
  await expect(
    page.getByRole("region", { name: "Save changes", includeHidden: true }),
  ).toBeAttached();
  const scrolled = await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    return window.scrollY;
  });
  expect(scrolled).toBeGreaterThan(100);
  const top = await page
    .getByRole("complementary")
    .first()
    .evaluate((sidebar) => sidebar.getBoundingClientRect().top);
  expect(Math.abs(top)).toBeLessThan(1);
});

test("moving to another settings page with unsaved changes warns first", async ({
  page,
}) => {
  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl(`${base}/notifications`));
  const nav = page.getByRole("navigation", { name: "Settings" });

  await page.getByRole("switch", { name: "Abandoned cart reminders" }).click();
  let message = "";
  page.once("dialog", async (dialog) => {
    message = dialog.message();
    await dialog.dismiss();
  });
  await nav.getByRole("link", { name: "Checkout" }).click();
  await expect.poll(() => message).toMatch(/^Leave this page\?/);
  await expect(page).toHaveURL(getPlatformUrl(`${base}/notifications`));

  page.once("dialog", (dialog) => dialog.accept());
  await nav.getByRole("link", { name: "Checkout" }).click();
  await expect(page).toHaveURL(getPlatformUrl(`${base}/checkout`));
  await expect(page.getByRole("region", { name: "Save changes" })).toBeHidden();
});

test("the domain page shows what comes after adding a domain", async ({
  page,
}) => {
  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl(`${base}/domain`));
  await expect(page.getByRole("button", { name: "Add domain" })).toBeVisible();
  const steps = page
    .getByRole("heading", { name: "What happens next" })
    .locator("xpath=following-sibling::ol[1]")
    .getByRole("listitem");
  await expect(steps).toHaveText([
    /Add a routing record/,
    /Prove it's yours, if asked/,
    /Watch each record go live/,
  ]);
});

for (const width of [1440, 390]) {
  test(`every settings tab starts its first card in the same place at ${width}px, loading and loaded`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width, height: 900 });
    await signInAsOwner(page, await getOwnerId());
    const firstCard = "main .rounded-xl.border.bg-card";
    const proxy = await createStreamHoldProxy(getE2ePort());
    const starts: Record<string, number | undefined> = {};
    try {
      for (const tab of [
        "general",
        "branding",
        "notifications",
        "checkout",
        "team",
        "domain",
        "developers",
      ]) {
        const hold = proxy.holdNextDocument();
        const navigation = page.goto(proxy.url(`${base}/${tab}`), {
          timeout: 60_000,
        });
        await hold.shellFlushed;
        await expect(
          page.locator('main [aria-busy="true"]').first(),
        ).toBeVisible();
        await waitForLayoutStable(page);
        starts[`${tab} loading`] = (await measureBox(page, firstCard))?.y;
        hold.release();
        await navigation;
        await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
        await waitForLayoutStable(page);
        starts[`${tab} loaded`] = (await measureBox(page, firstCard))?.y;
      }
    } finally {
      await proxy.close();
    }
    const first = starts["general loaded"];
    expect(first).toBeDefined();
    expect(starts).toEqual(
      Object.fromEntries(Object.keys(starts).map((key) => [key, first])),
    );
  });
}
