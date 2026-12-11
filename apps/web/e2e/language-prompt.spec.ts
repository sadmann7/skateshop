import { expect, test } from "@playwright/test";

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

  test("is offered English on the Spanish page", async ({ page }) => {
    await page.goto("/s/kickflip/es");
    await expect(
      page.getByRole("link", { name: "View in English" }),
    ).toBeVisible();
  });
});
