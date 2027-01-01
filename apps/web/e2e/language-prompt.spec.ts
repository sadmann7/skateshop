import { expect, type Page, test } from "@playwright/test";

import { setDemoStorePayments } from "./helpers";

test.afterAll(async () => {
  await setDemoStorePayments("rayo", false);
});

async function getStopsUnderPrompt(page: Page, key: string) {
  const covered: string[] = [];
  for (let stop = 0; stop < 45; stop++) {
    await page.keyboard.press(key);
    covered.push(
      ...(await page.evaluate(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        const stop = document.activeElement!;
        const prompt = document.querySelector("[data-language-prompt]")!;
        const box = stop.getBoundingClientRect();
        const over = prompt.getBoundingClientRect();
        const isPhoto = box.height > innerHeight / 2;
        if (stop === document.body || prompt.contains(stop) || isPhoto) {
          return [];
        }
        const isCovered =
          box.left < over.right &&
          over.left < box.right &&
          box.top < over.bottom &&
          over.top < box.bottom;
        return isCovered ? [stop.outerHTML] : [];
      })),
    );
  }
  return covered;
}

test.describe("a Spanish browser", () => {
  test.use({ locale: "es-ES" });

  test("is offered the Spanish page and keeps the query", async ({ page }) => {
    await page.goto("/s/kickflip/classic-deck?sort=price");
    const prompt = page.getByRole("link", { name: "Ver en español" });
    await expect(prompt).toBeVisible();
    await expect(
      page.locator('[lang="es"]').filter({ has: prompt }),
    ).toBeVisible();

    await prompt.click();
    await expect(page).toHaveURL(
      /\/s\/kickflip\/es\/tabla-clasica\?sort=price$/,
    );
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(page.getByRole("link", { name: /^Ver en/ })).toHaveCount(0);

    await page.goto("/s/kickflip", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("link", { name: "Ver en español" }),
    ).toHaveCount(0);
  });

  for (const path of ["/s/kickflip", "/s/kickflip/classic-deck"]) {
    test(`never covers the focused element on ${path}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 568 });
      await page.goto(path, { waitUntil: "networkidle" });
      await expect(
        page.getByRole("link", { name: "Ver en español" }),
      ).toBeVisible();
      expect(await getStopsUnderPrompt(page, "Tab")).toEqual([]);
      expect(await getStopsUnderPrompt(page, "Shift+Tab")).toEqual([]);
    });
  }

  test("stops asking once dismissed", async ({ page }) => {
    await page.goto("/s/kickflip");
    await page.getByRole("button", { name: "Cerrar", exact: true }).click();
    await expect(
      page.getByRole("link", { name: "Ver en español" }),
    ).toHaveCount(0);

    await page.reload({ waitUntil: "networkidle" });
    await expect(
      page.getByRole("link", { name: "Ver en español" }),
    ).toHaveCount(0);
  });

  test("isn't asked on a page already in Spanish", async ({ page }) => {
    await page.goto("/s/kickflip/es", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("button", { name: "Cerrar", exact: true }),
    ).toHaveCount(0);
  });
});

test.describe("an English browser", () => {
  test.use({ locale: "en-US" });

  test("isn't asked on the English page", async ({ page }) => {
    await page.goto("/s/kickflip", { waitUntil: "networkidle" });
    await expect(page.getByRole("link", { name: /^Ver en/ })).toHaveCount(0);
  });

  test("leaves Add to cart uncovered on a phone", async ({ page }) => {
    await setDemoStorePayments("rayo", true);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/s/rayo/محامل-سريعة", { waitUntil: "networkidle" });
    const button = page.locator("form").getByRole("button", {
      name: "أضف إلى السلة",
      exact: true,
    });
    await expect(button).toBeEnabled();
    await expect(button).toBeVisible();
    const prompt = page.getByRole("link", { name: "View in English" });
    await expect(prompt).toBeVisible();
    const boxes = await Promise.all(
      [button, page.locator("[data-language-prompt]")].map((item) =>
        item.boundingBox(),
      ),
    );
    expect(boxes[1]!.y + boxes[1]!.height).toBeLessThan(boxes[0]!.y);

    await button.evaluate((node) =>
      window.scrollBy(0, node.getBoundingClientRect().top - 72),
    );
    await expect(prompt).not.toBeInViewport();
    await expect(button).toBeInViewport({ ratio: 1 });
  });

  test("is offered English on the Spanish page", async ({ page }) => {
    await page.goto("/s/kickflip/es");
    await expect(
      page.getByRole("link", { name: "View in English" }),
    ).toBeVisible();
  });
});
