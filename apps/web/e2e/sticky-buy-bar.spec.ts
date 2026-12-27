import { expect, type Page, test } from "@playwright/test";

import { connectDemoStore } from "./helpers";

test.beforeAll(async () => {
  await connectDemoStore();
});

function getStop(page: Page) {
  return page.evaluate(async () => {
    // The bar mounts from an IntersectionObserver, a few frames after the scroll.
    await new Promise((resolve) => setTimeout(resolve, 100));
    const stop = document.activeElement!;
    const bar = document.querySelector("[data-sticky-buy-bar]");
    const { left, right, top, bottom } = stop.getBoundingClientRect();
    const ring = 2;
    const isCovered = [left, (left + right) / 2, right - 1].some((x) =>
      [top - ring, (top + bottom) / 2, bottom + ring].some((y) => {
        const topmost = document.elementFromPoint(x, y);
        return !topmost || bar?.contains(topmost);
      }),
    );
    return {
      name: stop.getAttribute("aria-label") ?? stop.textContent,
      isInFooter: stop.closest("footer") !== null,
      hasBar: bar !== null,
      isCovered,
    };
  });
}

for (const { width, fontSize, path } of [
  { width: 320, fontSize: "100%", path: "/s/kickflip/es/tabla-clasica" },
  { width: 390, fontSize: "100%", path: "/s/kickflip/classic-deck" },
  { width: 430, fontSize: "150%", path: "/s/kickflip/classic-deck" },
]) {
  test(`the buy bar never covers a focused footer link at ${width}px with ${fontSize} text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(path, { waitUntil: "networkidle" });
    await page.addStyleTag({ content: `html { font-size: ${fontSize} }` });

    const links = page.locator("footer a");
    const count = await links.count();
    await links.first().focus();
    await page.keyboard.press("Shift+Tab");

    for (const key of ["Tab", "Shift+Tab"]) {
      for (let index = 0; index < count; index++) {
        if (key === "Tab" || index > 0) await page.keyboard.press(key);
        expect(await getStop(page)).toMatchObject({
          isInFooter: true,
          hasBar: true,
          isCovered: false,
        });
      }
    }
  });
}

test("the buy bar doesn't cover the next stop when it appears", async ({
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
  expect(await getStop(page)).toMatchObject({
    hasBar: true,
    isCovered: false,
  });
});
