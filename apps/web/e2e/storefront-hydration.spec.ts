import { expect, type Page, test } from "@playwright/test";

import { getPlatformUrl } from "./helpers";

async function pauseReactBetweenComponents(page: Page) {
  await page.addInitScript(() => {
    const checksPerTask = 5;
    const frameMs = 10;
    const getNow = performance.now.bind(performance);
    let checks = 0;
    performance.now = () => {
      if (checks === 0) {
        queueMicrotask(() => {
          checks = 0;
        });
      }
      checks++;
      return checks > checksPerTask ? getNow() + frameMs : getNow();
    };
  });
}

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

async function expectCheckedLanguage(page: Page, name: string) {
  const banner = page.getByRole("banner");
  await expect
    .poll(() =>
      banner
        .locator('[data-slot="menu-radio-item"]')
        .last()
        .evaluate((element) =>
          Object.keys(element).some((key) => key.startsWith("__reactProps")),
        ),
    )
    .toBe(true);
  await banner.locator('[data-slot="menu-trigger"]').click();
  const items = page.getByRole("menuitemradio");
  await expect(items).toHaveCount(2);
  const current = page.getByRole("menuitemradio", { name });
  await expect(current).toHaveAttribute("aria-checked", "true");
  await expect(current.locator("svg")).toBeVisible();
  await expect(items.locator("svg")).toHaveCount(1);
}

test("the demo store opens from the landing page without errors when hydration pauses", async ({
  page,
}) => {
  await pauseReactBetweenComponents(page);
  const errors = collectErrors(page);

  await page.goto(getPlatformUrl("/"));
  await page
    .getByRole("banner")
    .getByRole("link", { name: "Demo store" })
    .click();
  await page.waitForURL(/\/s\/kickflip$/);

  await expectCheckedLanguage(page, "English");
  expect(errors).toEqual([]);
});

for (const [path, name] of [
  ["/s/kickflip/es", "Español"],
  ["/s/rayo", "العربية"],
] as const) {
  test(`${path} loads without errors when hydration pauses`, async ({
    page,
  }) => {
    await pauseReactBetweenComponents(page);
    const errors = collectErrors(page);

    await page.goto(getPlatformUrl(path));

    await expectCheckedLanguage(page, name);
    expect(errors).toEqual([]);
  });
}
