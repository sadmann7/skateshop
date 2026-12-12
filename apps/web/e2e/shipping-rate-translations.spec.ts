import { expect, test } from "@playwright/test";
import { placeholderOwnerId } from "@skateshop/db/seed";

import {
  connectDemoStore,
  getOwnerId,
  getPlatformUrl,
  setDemoStoreOwner,
  setShippingRates,
  signInAsOwner,
} from "./helpers";

const store = "kickflip";

test.beforeAll(async () => {
  await connectDemoStore();
});

test.afterAll(async () => {
  await setShippingRates(store, []);
  await setDemoStoreOwner(store, placeholderOwnerId);
});

test("an owner names a rate in Spanish and Spanish buyers see that name through checkout", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const ownerId = await getOwnerId();
  await setDemoStoreOwner(store, ownerId);
  await setShippingRates(store, [{ name: "Standard", amount: 599 }]);
  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${store}/shipping`));

  await page.getByRole("button", { name: "Edit Standard" }).click();
  const editor = page.getByRole("form", { name: "Edit Standard" });
  await editor.getByLabel("Name in Spanish").fill("Envío estándar");
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByRole("button", { name: "Edit Standard" }),
  ).toBeVisible();

  await page.goto(`/s/${store}/classic-deck`);
  await expect(page.locator("main details")).toContainText("Standard · $5.99");

  await page.goto(`/s/${store}/es/tabla-clasica`);
  await expect(page.locator("main details")).toContainText(
    "Envío estándar · 5,99 US$",
  );
  await page.getByRole("radio").first().check();
  await page
    .getByRole("button", { name: "Añadir al carrito", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goto(`/s/${store}/es/cart`);
  await page.getByRole("button", { name: "Pagar" }).click();

  await page.waitForURL(/checkout\.stripe\.com/);
  await expect(page.getByText("Envío estándar").first()).toBeVisible({
    timeout: 30_000,
  });

  await page.goto(getPlatformUrl(`/dashboard/${store}/shipping`));
  await page.getByRole("button", { name: "Edit Standard" }).click();
  await expect(
    page
      .getByRole("form", { name: "Edit Standard" })
      .getByLabel("Name in Spanish"),
  ).toHaveValue("Envío estándar");
});
