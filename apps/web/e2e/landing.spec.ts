import { expect, type Page, type Route, test } from "@playwright/test";

import { getPlatformUrl } from "./helpers";

async function openLanding(page: Page) {
  await page.goto(getPlatformUrl("/"));
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByRole("main").getByRole("link", { name: "Create my store" }),
  ).toBeVisible();
}

async function tabThroughPage(page: Page) {
  await page.evaluate(() => {
    const shadows = new Map<Element, string>();
    for (const element of document.querySelectorAll(
      "a, button, [data-slot='slider-thumb']",
    )) {
      shadows.set(element, getComputedStyle(element).boxShadow);
    }
    Object.assign(window, { restingShadows: shadows });
  });
  const stops: { name: string; indicator: string }[] = [];
  for (let step = 0; step < 100; step++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(async () => {
      const element = document.activeElement;
      if (!element || element === document.body) return null;
      if (element.localName === "nextjs-portal") return { skip: true };
      const isHidden = getComputedStyle(element).opacity === "0";
      const target =
        (isHidden && element.closest("label, [data-slot='slider-thumb']")) ||
        element;
      await Promise.allSettled(
        target.getAnimations().map((animation) => animation.finished),
      );
      const style = getComputedStyle(target);
      const restingShadows = (
        window as unknown as { restingShadows: Map<Element, string> }
      ).restingShadows;
      const hasOutline =
        style.outlineStyle !== "none" &&
        Number.parseFloat(style.outlineWidth) >= 2;
      const layerPattern = /,(?![^(]*\))/;
      const resting = new Set(
        (restingShadows.get(target) ?? "").split(layerPattern),
      );
      const hasRing = style.boxShadow
        .split(layerPattern)
        .some(
          (layer) =>
            !resting.has(layer) && / 0px 0px 0px (?!0px)[\d.]+px/.test(layer),
        );
      return {
        name: (
          element.getAttribute("aria-label") ||
          (element instanceof HTMLInputElement
            ? element.labels?.[0]?.textContent || element.type
            : element.textContent) ||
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
      expect(stops.map((stop) => stop.name)).toContain("Demo store");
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

    const command = page.getByText("git clone");
    const box = await command.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  });
}

test("a visitor's store name reaches the preview, the address and sign-up", async ({
  page,
}) => {
  await openLanding(page);

  await page.getByLabel("Name your store").fill("Fern & Clay");

  const hero = page.getByRole("region", { name: "Open your own online store" });
  await expect(hero.getByText("Fern & Clay", { exact: true })).toBeVisible();
  await expect(hero.getByText(/^fern-clay\./)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Set up Fern & Clay today" }),
  ).toBeVisible();

  await page.getByLabel("Name your store").press("Enter");
  await page.waitForURL(/\/sign-up/);
  expect(new URL(page.url()).searchParams.get("redirect_url")).toBe(
    "/dashboard/new?name=Fern+%26+Clay",
  );
});

test("buying in the preview store shows the sale and an order to ship", async ({
  page,
}) => {
  await openLanding(page);

  await page.getByRole("button", { name: "Buy Blue teapot" }).click();

  await expect(page.getByText("Sold: Blue teapot for $64.00")).toBeVisible();
  await expect(page.getByText("$61.84 to you")).toBeVisible();
  await expect(page.getByText("2 left")).toBeVisible();
  const orders = page.getByRole("region", { name: "Orders reach" });
  await expect(orders.getByText("Blue teapot")).toBeVisible();

  await orders.getByRole("button", { name: "Mark as shipped" }).click();
  await expect(orders.getByText("Shipping email sent")).toBeVisible();
});

test("the pickers under the preview change the whole page by keyboard", async ({
  page,
}) => {
  await openLanding(page);
  const orders = page.getByRole("region", { name: "Orders reach" });
  const languages = page.getByRole("region", { name: "Your store in" });
  await expect(orders.getByText("Bottle vase")).toBeVisible();
  await expect(languages.getByText("Tetera azul")).toBeVisible();

  await page.getByRole("button", { name: "Buy Bottle vase" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "Pottery" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Plants" })).toBeChecked();
  await expect(
    page.getByRole("button", { name: "Buy Round cactus" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Sell it for $18.00" }),
  ).toBeVisible();
  await expect(orders.getByText("Round cactus")).toBeVisible();
  await expect(languages.getByText("Planta cebra")).toBeVisible();

  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Use my photo" }),
  ).toBeFocused();

  const closing = page.getByRole("contentinfo");
  await expect(closing).toHaveCSS("background-color", "rgb(255, 200, 0)");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await expect(closing).not.toHaveCSS("background-color", "rgb(255, 200, 0)");
});

test("a visitor's own photo becomes the product", async ({ page }) => {
  await openLanding(page);

  await page
    .getByLabel("Photo of something you sell")
    .setInputFiles("public/images/landing/aloe.webp");
  await page.getByLabel("Product name").fill("Aloe in glass");
  await page.getByLabel("Price in dollars").fill("40");

  await expect(
    page.getByRole("heading", { name: "Sell it for $40.00, keep $38.54" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Buy Aloe in glass" }).click();
  await expect(page.getByText("Sold: Aloe in glass for $40.00")).toBeVisible();
});

test("skipping to content passes the landing page's menu", async ({ page }) => {
  await openLanding(page);
  await expect(
    page.getByRole("banner").getByRole("link", { name: "Sign in" }),
  ).toBeVisible();

  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Name your store")).toBeFocused();
});

test("the landing page says payments are in test mode", async ({ page }) => {
  await openLanding(page);

  await expect(
    page.getByText("In preview: test payments only, no real cards yet."),
  ).toBeVisible();
});

test("a store name typed before the page's scripts load is kept", async ({
  page,
}) => {
  const heldRoutes: Route[] = [];
  let areScriptsHeld = true;
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    if (areScriptsHeld) heldRoutes.push(route);
    else await route.continue();
  });

  await page.goto(getPlatformUrl("/"), { waitUntil: "commit" });
  await page.getByLabel("Name your store").fill("Fern & Clay");
  expect(heldRoutes.length).toBeGreaterThan(0);
  areScriptsHeld = false;
  await Promise.all(heldRoutes.map((route) => route.continue()));

  await expect(
    page.getByRole("main").getByRole("link", { name: "Create my store" }),
  ).toHaveAttribute("href", /Fern/);
});
