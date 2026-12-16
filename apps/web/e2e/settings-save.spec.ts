import { expect, test } from "@playwright/test";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "settings-save-e2e";
const settingsUrl = (page: string) =>
  getPlatformUrl(`/dashboard/${slug}/settings/${page}`);

test.beforeAll(async () => {
  await createStoreWithProduct(slug, await getOwnerId(), ["en", "es"]);
});

test.afterAll(async () => {
  await removeStore(slug);
});

test("each settings page saves its own fields from the save bar", async ({
  page,
}) => {
  await signInAsOwner(page, await getOwnerId());
  await page.goto(settingsUrl("general"));
  const saveBar = page.getByRole("region", { name: "Save changes" });
  await expect(saveBar).toBeHidden();

  await page.getByLabel("Store name").fill("Ledge Supply");
  await expect(saveBar.getByText("Unsaved changes")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save", exact: true }),
  ).toHaveCount(1);

  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("link", { name: "Orders" }).first().click();
  await expect(page).toHaveURL(/\/settings\/general$/);

  await page.keyboard.press("ControlOrMeta+s");
  await expect(saveBar.getByRole("status")).toHaveText("Saved");
  await expect(saveBar).toBeHidden();

  await page.goto(settingsUrl("notifications"));
  await expect(saveBar).toBeHidden();
  await page.getByRole("switch", { name: "Abandoned cart reminders" }).click();
  await page.getByRole("switch", { name: "Low-stock emails" }).click();
  await page.getByLabel("Email me when stock drops below").fill("7");
  await saveBar.getByRole("button", { name: "Save", exact: true }).click();
  await expect(saveBar.getByRole("status")).toHaveText("Saved");
  await expect(saveBar).toBeHidden();

  await page.goto(settingsUrl("checkout"));
  await page.getByLabel("Limit per order").fill("4");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(saveBar.getByRole("status")).toHaveText("Saved");

  await page.goto(settingsUrl("general"));
  await expect(page.getByLabel("Store name")).toHaveValue("Ledge Supply");
  await page.goto(settingsUrl("notifications"));
  await expect(
    page.getByRole("switch", { name: "Abandoned cart reminders" }),
  ).toBeChecked();
  await expect(page.getByLabel("Email me when stock drops below")).toHaveValue(
    "7",
  );
  await page.goto(settingsUrl("checkout"));
  await expect(page.getByLabel("Limit per order")).toHaveValue("4");
  await expect(saveBar).toBeHidden();
});

test("discard resets the page and hides the save bar", async ({ page }) => {
  await signInAsOwner(page, await getOwnerId());
  await page.goto(settingsUrl("general"));
  const saveBar = page.getByRole("region", { name: "Save changes" });

  const name = page.getByLabel("Store name");
  const original = await name.inputValue();
  const spanish = page.getByRole("switch", { name: "Español" });
  const hasSpanish = await spanish.isChecked();

  await name.fill("Discarded Name");
  await spanish.click();
  await expect(saveBar).toBeVisible();

  await saveBar.getByRole("button", { name: "Discard" }).click();
  await expect(saveBar).toBeHidden();
  await expect(name).toHaveValue(original);
  await expect(spanish).toBeChecked({ checked: hasSpanish });
  await expect(spanish).toBeFocused();
});

test("a field with an error keeps the page from saving", async ({ page }) => {
  await signInAsOwner(page, await getOwnerId());
  await page.goto(settingsUrl("checkout"));
  const saveBar = page.getByRole("region", { name: "Save changes" });

  const limit = page.getByLabel("Limit per order");
  const original = await limit.inputValue();
  await limit.evaluate((input: HTMLInputElement) => {
    input.removeAttribute("max");
  });
  await limit.fill("20000");
  await saveBar.getByRole("button", { name: "Save", exact: true }).click();

  await expect(page.getByText(/Pick a limit from 1 to/)).toBeVisible();
  await expect(saveBar.getByRole("status")).toHaveText(
    "Fix the highlighted settings to save.",
  );
  await expect(limit).toBeFocused();

  page.once("dialog", (dialog) => dialog.accept());
  await page.reload();
  await expect(limit).toHaveValue(original);
});
