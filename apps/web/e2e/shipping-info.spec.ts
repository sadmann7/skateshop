import { expect, type Page, test } from "@playwright/test";

import { connectDemoStore, setShippingRates } from "./helpers";

const store = "/s/kickflip";

test.beforeAll(async () => {
  await connectDemoStore();
  await setShippingRates("kickflip", [
    { name: "Local pickup", amount: 0, kind: "pickup" },
    { name: "Standard", amount: 599 },
  ]);
});

test.afterAll(async () => {
  await setShippingRates("kickflip", []);
});

async function addToCart(page: Page, path: string, button: string) {
  await page.goto(`${store}${path}`);
  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: button, exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
}

test("a buyer sees where the store ships on the product and cart pages", async ({
  page,
}) => {
  await page.goto(`${store}/classic-deck`);
  const shipping = page.locator("main details");
  await expect(shipping).toContainText("Ships to: United States");

  await addToCart(page, "/classic-deck", "Add to cart");
  await page.goto(`${store}/cart`);
  const summary = page.getByRole("region", { name: "Summary" });
  await expect(summary).toContainText("Ships to: United States");
  await expect(summary).toContainText(
    "Shipping from $5.99 is added at checkout. Local pickup is free.",
  );
  await expect(summary).not.toContainText("Free shipping");
});

test("a Spanish buyer sees where the store ships, in Spanish", async ({
  page,
}) => {
  await page.goto(`${store}/es`);
  await expect(page.getByText("Envíos desde Columbus, Ohio.")).toBeVisible();

  await page.goto(`${store}/es/tabla-clasica`);
  const shipping = page.locator("main details");
  await expect(shipping).toContainText("Envíos a: Estados Unidos");

  await addToCart(page, "/es/tabla-clasica", "Añadir al carrito");
  await page.goto(`${store}/es/cart`);
  const summary = page.getByRole("region", { name: "Resumen" });
  await expect(summary).toContainText("Envíos a: Estados Unidos");
  await expect(summary).toContainText("La recogida en tienda es gratis.");
  await expect(summary).not.toContainText("envío gratis");
});
