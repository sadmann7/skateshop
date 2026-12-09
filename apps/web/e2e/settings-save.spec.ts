import { expect, test } from "@playwright/test";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "settings-save-e2e";

test.beforeAll(async () => {
  await createStoreWithProduct(slug, await getOwnerId(), ["en", "es"]);
});

test.afterAll(async () => {
  await removeStore(slug);
});

test("one Save stores edits from several settings sections", async ({
  page,
}) => {
  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl(`/dashboard/${slug}/settings`));

  await expect(
    page.getByRole("button", { name: "Save", exact: true }),
  ).toHaveCount(1);

  await page.getByLabel("Store name").fill("Ledge Supply");
  await page.getByRole("switch", { name: "Abandoned cart reminders" }).click();
  await page.getByRole("switch", { name: "Low-stock emails" }).click();
  await page.getByLabel("Email me when stock drops below").fill("7");
  await expect(
    page.getByText("Unsaved changes in General and Emails."),
  ).toBeVisible();

  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("link", { name: "Orders" }).first().click();
  await expect(page).toHaveURL(/\/settings$/);

  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByText("Settings saved.")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Store name")).toHaveValue("Ledge Supply");
  await expect(
    page.getByRole("switch", { name: "Abandoned cart reminders" }),
  ).toBeChecked();
  await expect(page.getByLabel("Email me when stock drops below")).toHaveValue(
    "7",
  );
  await expect(page.getByText("All changes saved.")).toBeVisible();
});

test("a section with an error keeps the whole page from saving", async ({
  page,
}) => {
  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl(`/dashboard/${slug}/settings`));

  const name = page.getByLabel("Store name");
  const original = await name.inputValue();
  await name.fill("Half Saved");
  const lowStock = page.getByRole("switch", { name: "Low-stock emails" });
  if (!(await lowStock.isChecked())) await lowStock.click();
  const threshold = page.getByLabel("Email me when stock drops below");
  await threshold.evaluate((input: HTMLInputElement) => {
    input.removeAttribute("max");
  });
  await threshold.fill("20000");
  await page.getByRole("button", { name: "Save", exact: true }).click();

  await expect(
    page.getByText("Pick a stock level from 1 to 10,000."),
  ).toBeVisible();
  await expect(threshold).toBeFocused();

  page.once("dialog", (dialog) => dialog.accept());
  await page.reload();
  await expect(page.getByLabel("Store name")).toHaveValue(original);
});
