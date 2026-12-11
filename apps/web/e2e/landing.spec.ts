import { expect, type Page, test } from "@playwright/test";

import { getPlatformUrl } from "./helpers";

async function openLanding(page: Page) {
  await page.goto(getPlatformUrl("/"));
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByRole("banner").getByRole("link", { name: "Open a store" }),
  ).toBeVisible();
}

async function tabThroughPage(page: Page) {
  await page.evaluate(() => {
    const shadows = new Map<Element, string>();
    for (const element of document.querySelectorAll("a, button")) {
      shadows.set(element, getComputedStyle(element).boxShadow);
    }
    Object.assign(window, { restingShadows: shadows });
  });
  const stops: { name: string; indicator: string }[] = [];
  for (let step = 0; step < 100; step++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const element = document.activeElement;
      if (!element || element === document.body) return null;
      if (element.localName === "nextjs-portal") return { skip: true };
      const style = getComputedStyle(element);
      const restingShadows = (
        window as unknown as { restingShadows: Map<Element, string> }
      ).restingShadows;
      const hasOutline =
        style.outlineStyle !== "none" &&
        Number.parseFloat(style.outlineWidth) >= 2;
      const layerPattern = /,(?![^(]*\))/;
      const resting = new Set(
        (restingShadows.get(element) ?? "").split(layerPattern),
      );
      const hasRing = style.boxShadow
        .split(layerPattern)
        .some(
          (layer) =>
            !resting.has(layer) && / 0px 0px 0px (?!0px)[\d.]+px/.test(layer),
        );
      return {
        name: (
          element.getAttribute("aria-label") ??
          element.textContent ??
          ""
        ).trim(),
        indicator: hasOutline ? "outline" : hasRing ? "ring" : "none",
      };
    });
    if (!stop) break;
    if ("skip" in stop) continue;
    stops.push(stop);
  }
  return stops;
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test("every control on the landing page shows a focus indicator", async ({
      page,
    }) => {
      await openLanding(page);

      const stops = await tabThroughPage(page);

      expect(stops.length).toBeGreaterThan(5);
      expect(stops.map((stop) => stop.name)).toContain("See a demo store");
      for (const stop of stops) {
        expect
          .soft(stop.indicator, `focus indicator on "${stop.name}"`)
          .not.toBe("none");
      }
    });
  });
}

for (const width of [320, 360, 390]) {
  test(`the landing page doesn't scroll sideways at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await openLanding(page);

    const scrollWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(scrollWidth).toBe(width);

    const previews = page.locator("main img");
    await expect(previews).toHaveCount(3);
    for (const part of await page.locator("main img, footer nav").all()) {
      const box = await part.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    }
  });
}

test("the skip link moves focus to the store introduction", async ({
  page,
}) => {
  await openLanding(page);
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
});

test("the closing heading still highlights after navigating back", async ({
  page,
}) => {
  await openLanding(page);
  const heading = page.getByRole("heading", { name: /Choose a name/ });
  const words = heading.locator(".mo-w");
  await expect(words.first()).toBeAttached();
  await page.getByRole("banner").getByRole("link", { name: "Sign in" }).click();
  await page.waitForURL(getPlatformUrl("/sign-in"));
  await page.goBack();
  await page
    .getByRole("navigation", { name: "Footer" })
    .scrollIntoViewIfNeeded();
  await expect(words.first()).toHaveClass(/\bis-on\b/);
  await expect(words.last()).toHaveClass(/\bis-on\b/);
});
