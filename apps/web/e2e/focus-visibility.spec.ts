import { expect, type Locator, type Page, test } from "@playwright/test";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "focus-visibility-e2e";

test.beforeAll(async () => {
  await createStoreWithProduct(slug, await getOwnerId(), ["en"]);
});

test.afterAll(async () => {
  await removeStore(slug);
});

async function getHiddenFocusStops(page: Page, stopCount: number) {
  const hidden: string[] = [];
  for (let stop = 0; stop < stopCount; stop++) {
    await page.keyboard.press("Tab");
    const focused = await page.evaluateHandle(
      () => document.activeElement as HTMLElement,
    );
    const withFocus = await page.screenshot({ animations: "disabled" });
    await focused.evaluate((node) => node.blur());
    const withoutFocus = await page.screenshot({ animations: "disabled" });
    await focused.evaluate((node) => node.focus({ preventScroll: true }));
    const withFocusAgain = await page.screenshot({ animations: "disabled" });
    if (withFocus.equals(withoutFocus) || withFocusAgain.equals(withoutFocus)) {
      hidden.push(await focused.evaluate((node) => node.outerHTML));
    }
  }
  return hidden.filter((markup) => !markup.startsWith("<nextjs-portal"));
}

test.describe("in Windows High Contrast", () => {
  test.use({ contextOptions: { forcedColors: "active" } });

  for (const [path, stopCount] of [
    ["/", 20],
    ["/s/kickflip/classic-deck", 12],
    ["/sign-in", 2],
  ] as const) {
    test(`every keyboard stop on ${path} shows its focus`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(await getHiddenFocusStops(page, stopCount)).toEqual([]);
    });
  }

  for (const colorScheme of ["light", "dark"] as const) {
    test(`the chosen size looks different from the others in the ${colorScheme} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(`/s/${slug}/curb-wax`);
      await expect(page.getByRole("radio", { name: "Original" })).toBeChecked();
      const chosen = page.locator("label", { hasText: "Original" });
      const highlight = await page.evaluate(() => {
        document.body.style.backgroundColor = "Highlight";
        return getComputedStyle(document.body).backgroundColor;
      });
      await expect(chosen).toHaveCSS("background-color", highlight);
    });
  }
});

function getRingContrast(control: Locator) {
  return control.evaluate((node) => {
    const canvas = document.createElement("canvas").getContext("2d")!;
    function getLuminance(...layers: string[]) {
      for (const layer of layers) {
        canvas.fillStyle = layer;
        canvas.fillRect(0, 0, 1, 1);
      }
      const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((value) =>
        value <= 10 ? value / 3294.6 : ((value / 255 + 0.055) / 1.055) ** 2.4,
      );
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    }
    const page = getComputedStyle(document.body).backgroundColor;
    const ring = getComputedStyle(node).getPropertyValue("--tw-ring-color");
    const [lighter, darker] = [
      getLuminance(page),
      getLuminance(page, ring),
    ].sort((a, b) => b - a);
    return (lighter! + 0.05) / (darker! + 0.05);
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`focus on dashboard links and delete buttons stands out in the ${colorScheme} theme`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await signInAsOwner(page, await getOwnerId());
    await page.goto(getPlatformUrl(`/dashboard/${slug}/settings`));

    const link = page.getByRole("link", { name: "Products" }).first();
    await link.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    expect(await getRingContrast(link)).toBeGreaterThanOrEqual(3);

    const archive = page.getByRole("button", { name: /^Archive store/ });
    await archive.focus();
    await expect(archive).toHaveCSS(
      "border-color",
      await archive.evaluate((button) => getComputedStyle(button).color),
    );
  });
}
