import { expect, test } from "@playwright/test";
import { placeholderOwnerId } from "@skateshop/db/seed";

import {
  getOwnerId,
  getPlatformUrl,
  setDemoStoreOwner,
  setShippingRates,
  signInAsOwner,
} from "./helpers";

const store = "kickflip";

test.afterAll(async () => {
  await setShippingRates(store, []);
  await setDemoStoreOwner(store, placeholderOwnerId);
});

test("an owner edits a shipping rate in place", async ({ page }) => {
  test.setTimeout(120_000);
  const ownerId = await getOwnerId();
  await setDemoStoreOwner(store, ownerId);
  await setShippingRates(store, [
    { name: "Standard", amount: 599 },
    { name: "Courier", amount: 899 },
  ]);
  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${store}/shipping`));

  const rates = page.getByRole("list");
  await expect(rates.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("button", { name: "Edit Standard" }).click();

  const name = page.getByLabel("Name").first();
  await expect(name).toBeFocused();
  await name.fill("Changed my mind");
  await page.keyboard.press("Escape");
  await expect(rates).toContainText("Standard");
  await expect(
    page.getByRole("button", { name: "Edit Standard" }),
  ).toBeFocused();

  await page.getByRole("button", { name: "Edit Standard" }).click();
  await page.getByLabel("Name").first().fill("");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByText("Name the rate, such as Standard."),
  ).toBeVisible();

  await page.getByLabel("Name").first().fill("Standard");
  await page.getByLabel("Price (USD)").first().fill("abc");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByText("Enter a price, such as 4.99 or 0."),
  ).toBeVisible();
  await expect(page.getByLabel("Price (USD)").first()).toBeFocused();

  await page.getByLabel("Name").first().fill("Express");
  await page.getByLabel("Price (USD)").first().fill("12.50");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(rates.getByRole("listitem")).toHaveCount(2);
  await expect(rates.getByRole("listitem").last()).toContainText("Express");
  await expect(rates).toContainText("$12.50");
  await expect(
    page.getByRole("button", { name: "Edit Express" }),
  ).toBeFocused();
  await expect(
    page.getByRole("complementary", { name: "Checkout" }),
  ).toContainText("Delivery from $8.99");
});

test("an owner adds a pickup rate that keeps its type through a typo", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const ownerId = await getOwnerId();
  await setDemoStoreOwner(store, ownerId);
  await setShippingRates(store, [{ name: "Standard", amount: 599 }]);
  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${store}/shipping`));

  const form = page.getByRole("form", { name: "Add a rate" });
  await form.getByRole("radio", { name: "Local pickup" }).check();
  await form.getByLabel("Name", { exact: true }).fill("Pickup at the shop");
  await form.getByLabel("Price (USD)").fill("abc");
  await form.getByRole("button", { name: "Add rate" }).click();
  await expect(
    form.getByText("Enter a price, such as 4.99 or 0."),
  ).toBeVisible();
  await expect(form.getByRole("radio", { name: "Local pickup" })).toBeChecked();

  await form.getByLabel("Price (USD)").fill("0");
  await form.getByRole("button", { name: "Add rate" }).click();
  const rates = page.getByRole("list");
  await expect(rates.getByRole("listitem")).toHaveCount(2);
  await expect(rates.getByRole("listitem").last()).toContainText(
    "Pickup at the shop",
  );
  await expect(rates.getByRole("listitem").last()).toContainText("Pickup");
  const checkout = page.getByRole("complementary", { name: "Checkout" });
  await expect(checkout).toContainText("United States");
  await expect(checkout).toContainText("Delivery from $5.99");
  await expect(checkout).not.toContainText("Free");
});
