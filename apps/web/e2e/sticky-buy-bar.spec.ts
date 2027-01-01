import { expect, type Page, test } from "@playwright/test";

import { connectDemoStore, setDemoStorePayments } from "./helpers";

test.beforeAll(async () => {
  await connectDemoStore();
  await setDemoStorePayments("rayo", true);
});

test.afterAll(async () => {
  await setDemoStorePayments("rayo", false);
});

function getCoveredStop(page: Page) {
  return page.evaluate(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const stop = document.activeElement!;
    const bar = document.querySelector("[data-sticky-buy-bar]");
    if (!bar || bar.contains(stop)) return [];
    const { left, right, bottom } = stop.getBoundingClientRect();
    const ringWidth = 2;
    const isCovered = [left, (left + right) / 2, right - 1].some((x) => {
      const topmost = document.elementFromPoint(x, bottom + ringWidth);
      return !topmost || bar.contains(topmost);
    });
    return isCovered ? [stop.outerHTML] : [];
  });
}

for (const { width, height, fontSize } of [
  { width: 320, height: 568, fontSize: "100%" },
  { width: 390, height: 568, fontSize: "100%" },
  { width: 430, height: 740, fontSize: "125%" },
]) {
  test(`the buy bar never covers the focused element at ${width}px with ${fontSize} text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/s/kickflip/classic-deck", { waitUntil: "networkidle" });
    await page.addStyleTag({ content: `html { font-size: ${fontSize} }` });
    await expect(page.locator("[data-sticky-buy-bar]")).toBeVisible();

    const covered: string[] = [];
    for (const [key, end] of [
      ["Tab", page.locator("footer a").last()],
      ["Shift+Tab", page.locator("a[href='#main-content']")],
    ] as const) {
      do {
        await page.keyboard.press(key);
        covered.push(...(await getCoveredStop(page)));
      } while (
        !(await end.evaluate((node) => node === document.activeElement))
      );
    }
    expect(covered).toEqual([]);
  });
}

for (const { path, width, fontSize } of [
  { path: "/s/kickflip/es/tabla-clasica", width: 320, fontSize: "150%" },
  { path: "/s/kickflip/es/tabla-clasica", width: 213, fontSize: "100%" },
  { path: "/s/kickflip/classic-deck", width: 320, fontSize: "150%" },
  { path: "/s/rayo/لوح-البرق", width: 320, fontSize: "150%" },
]) {
  test(`the price and the button fit side by side on ${path} at ${width}px with ${fontSize} text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 568 });
    await page.goto(path, { waitUntil: "networkidle" });
    await page.addStyleTag({ content: `html { font-size: ${fontSize} }` });
    await page.locator("footer").scrollIntoViewIfNeeded();
    const bar = page.locator("[data-sticky-buy-bar]");
    const price = (await bar.locator("bdi").first().boundingBox())!;
    const button = (await bar.getByRole("button").boundingBox())!;
    const [first, second] = [price, button].sort((a, b) => a.x - b.x);
    expect(first!.x + first!.width).toBeLessThanOrEqual(second!.x);
    expect(second!.x + second!.width).toBeLessThanOrEqual(width);
    expect(
      await bar
        .getByRole("button")
        .evaluate((node) => node.scrollHeight <= node.clientHeight),
    ).toBe(true);
  });
}

test("the buy bar doesn't cover the focused element when it appears", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto("/s/kickflip/classic-deck", { waitUntil: "networkidle" });
  await page
    .locator("form")
    .getByRole("button", { name: "Add to cart" })
    .evaluate((button) => {
      const summary = document.querySelector("summary")!;
      const details = summary.closest("details")!;
      const headerBottom = 57;
      button.focus({ preventScroll: true });
      const top = button.getBoundingClientRect().bottom - headerBottom - 2;
      const overflow =
        summary.getBoundingClientRect().bottom - top - innerHeight;
      details.style.marginTop = `${10 - overflow}px`;
      scrollTo(0, scrollY + top);
    });

  await page.keyboard.press("Tab");
  await expect(page.locator("summary")).toBeFocused();
  await expect(page.locator("[data-sticky-buy-bar]")).toBeVisible();
  expect(await getCoveredStop(page)).toEqual([]);
});

test("the buy bar doesn't cover the last footer link when the jump there brings it up", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 568 });
  await page.goto("/s/kickflip/classic-deck", { waitUntil: "networkidle" });
  const bar = page.locator("[data-sticky-buy-bar]");
  await page
    .locator("form")
    .getByRole("button", { name: "Add to cart" })
    .scrollIntoViewIfNeeded();
  await expect(bar).toBeHidden();

  await page.locator("footer a").last().focus();
  await expect(bar).toBeVisible();
  expect(await getCoveredStop(page)).toEqual([]);
});

test("leaving a product page takes the room for the buy bar with it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 568 });
  await page.goto("/s/kickflip/classic-deck", { waitUntil: "networkidle" });
  const root = page.locator("html");
  await expect(root).toHaveCSS("scroll-padding-bottom", "72px");

  await page.getByRole("link", { name: "All products" }).first().click();
  await expect(page).toHaveURL(/\/s\/kickflip$/);
  await expect(root).toHaveCSS("scroll-padding-bottom", "auto");
  await expect(page.locator("footer")).toHaveCSS("padding-bottom", "0px");
});
