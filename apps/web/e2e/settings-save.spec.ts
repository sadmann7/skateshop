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
  const saveBar = page.getByRole("region", { name: "Save changes" });
  await expect(saveBar).toBeHidden();

  await page.getByLabel("Store name").fill("Ledge Supply");
  await page.getByRole("switch", { name: "Abandoned cart reminders" }).click();
  await page.getByRole("switch", { name: "Low-stock emails" }).click();
  await page.getByLabel("Email me when stock drops below").fill("7");
  await expect(saveBar.getByText("Unsaved changes")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save", exact: true }),
  ).toHaveCount(1);

  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("link", { name: "Orders" }).first().click();
  await expect(page).toHaveURL(/\/settings$/);

  await page.keyboard.press("ControlOrMeta+s");
  await expect(saveBar.getByRole("status")).toHaveText("Saved");
  await expect(saveBar).toBeHidden();

  await page.reload();
  await expect(page.getByLabel("Store name")).toHaveValue("Ledge Supply");
  await expect(
    page.getByRole("switch", { name: "Abandoned cart reminders" }),
  ).toBeChecked();
  await expect(page.getByLabel("Email me when stock drops below")).toHaveValue(
    "7",
  );
  await expect(saveBar).toBeHidden();
});

test("discard resets every section and hides the save bar", async ({
  page,
}) => {
  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl(`/dashboard/${slug}/settings`));
  const saveBar = page.getByRole("region", { name: "Save changes" });

  const name = page.getByLabel("Store name");
  const original = await name.inputValue();
  const reminders = page.getByRole("switch", {
    name: "Abandoned cart reminders",
  });
  const hasReminders = await reminders.isChecked();
  const limit = page.getByLabel("Limit per order");
  const originalLimit = await limit.inputValue();

  await name.fill("Discarded Name");
  await reminders.click();
  await limit.fill("3");
  await expect(saveBar).toBeVisible();

  await saveBar.getByRole("button", { name: "Discard" }).click();
  await expect(saveBar).toBeHidden();
  await expect(name).toHaveValue(original);
  await expect(reminders).toBeChecked({ checked: hasReminders });
  await expect(limit).toHaveValue(originalLimit);
  await expect(limit).toBeFocused();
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
