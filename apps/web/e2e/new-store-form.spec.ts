import { expect, test } from "@playwright/test";

import {
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const newStoreSlugs = ["one-language-supply", "two-language-supply"];

test.afterAll(async () => {
  for (const slug of newStoreSlugs) await removeStore(slug);
});

test("the new store form explains what's missing and flags a reserved subdomain as it's typed", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl("/dashboard/new"));

  const name = page.getByLabel("Store name");
  const subdomain = page.getByLabel("Subdomain");
  await page.getByRole("button", { name: "Create store" }).click();

  await expect(page.getByText("Name your store.")).toBeVisible();
  await expect(page.getByText("Choose a subdomain.")).toBeVisible();
  await expect(
    page.getByText("Choose the country the store sells from."),
  ).toBeVisible();
  await expect(name).toBeFocused();
  await expect(page).toHaveURL(/\/dashboard\/new$/);

  await name.fill("Admin");
  await expect(subdomain).toHaveValue("admin");
  await expect(page.getByText("That subdomain is reserved.")).toBeVisible();
  await expect(subdomain).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Name your store.")).toBeHidden();

  await subdomain.fill("halfpipe-supply");
  await expect(page.getByText("That subdomain is reserved.")).toBeHidden();
  await expect(
    page.getByRole("complementary", { name: "New store summary" }),
  ).toContainText("halfpipe-supply.");
});

test("the default language is only a choice with two or more languages", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signInAsOwner(page, await getOwnerId());

  const english = page.getByRole("checkbox", { name: "English" });
  const spanish = page.getByRole("checkbox", { name: "Spanish" });
  const picker = page.getByRole("combobox", { name: "Default language" });
  const defaultLocale = page.locator('input[name="defaultLocale"]');

  async function openForm(name: string) {
    await page.goto(getPlatformUrl("/dashboard/new"));
    await page.getByLabel("Store name").fill(name);
    await page.getByRole("combobox", { name: "Country" }).click();
    await page.getByRole("option", { name: "Canada (CAD)" }).click();
  }

  async function createStore(slug: string) {
    await removeStore(slug);
    await page.getByRole("button", { name: "Create store" }).click();
    await page.waitForURL(getPlatformUrl(`/dashboard/${slug}`));
    await page.goto(getPlatformUrl(`/dashboard/${slug}/settings/general`));
  }

  await openForm("One Language Supply");
  await expect(picker).toHaveCount(0);
  await expect(defaultLocale).toHaveValue("en");

  await spanish.focus();
  await spanish.press("Space");
  await expect(picker).toBeVisible();
  await expect(spanish).toBeFocused();
  await spanish.press("Space");
  await expect(picker).toHaveCount(0);
  await expect(spanish).toBeFocused();

  await english.press("Space");
  await page.getByRole("button", { name: "Create store" }).click();
  await expect(page.getByText("Choose at least one language.")).toBeVisible();
  await expect(page.getByText(/Pick a default language/)).toHaveCount(0);
  await expect(english).toBeFocused();

  await spanish.press("Space");
  await expect(picker).toHaveCount(0);
  await createStore("one-language-supply");
  await expect(defaultLocale).toHaveValue("es");

  await openForm("Two Language Supply");
  await spanish.press("Space");
  await picker.click();
  await page.getByRole("option", { name: "Spanish" }).click();
  await createStore("two-language-supply");
  await expect(defaultLocale).toHaveValue("es");
  await expect(
    page.locator('input[type="hidden"][name="locales"]'),
  ).toHaveCount(2);
});
