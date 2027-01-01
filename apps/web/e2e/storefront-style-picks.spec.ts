import { expect, type Page, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "style-picks-e2e";

test.beforeAll(async () => {
  await createStoreWithProduct(slug, await getOwnerId(), ["en"]);
});

test.afterAll(async () => {
  await removeStore(slug);
});

async function getSavedStyle() {
  const db = createDb(getDatabaseUrl());
  try {
    const result = await db.$client.query<{
      style: string;
      accentStrength: string | null;
      headingFont: string | null;
      bodyFont: string | null;
    }>(
      `select style, accent_strength as "accentStrength",
         heading_font as "headingFont", body_font as "bodyFont"
       from skateshop.stores where slug = $1`,
      [slug],
    );
    return result.rows[0];
  } finally {
    await db.$client.end();
  }
}

function field(page: Page, name: string) {
  return page.getByRole("combobox", { name });
}

async function choose(page: Page, name: string, option: string) {
  await field(page, name).click();
  await page.getByRole("option", { name: new RegExp(`^${option}`) }).click();
}

function publishButton(page: Page) {
  return page.getByRole("button", { name: /^Publish/ });
}

async function publish(page: Page) {
  await publishButton(page).click();
  await expect(
    page.getByRole("status").filter({ hasText: /^Published$/ }),
  ).toBeVisible();
}

test("style picks follow the style until the owner changes them", async ({
  page,
}) => {
  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl(`/dashboard/${slug}/storefront`));

  await expect(field(page, "Heading font")).toHaveText("Geist");
  await expect(
    page.getByText("From the Plain style", { exact: true }),
  ).toHaveCount(3);
  await field(page, "Heading font").click();
  await expect(page.getByRole("option", { name: /^Geist Sans/ })).toContainText(
    "Plain style",
  );
  await expect(page.getByRole("option", { name: /Style default/ })).toHaveCount(
    0,
  );
  await page.keyboard.press("Escape");

  await choose(page, "Heading font", "Geist Sans");
  await expect(publishButton(page)).toHaveAccessibleName("Publish");
  await expect(publishButton(page)).toBeDisabled();

  await page.getByRole("radio", { name: /^Soft/ }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(field(page, "Strength")).toHaveText("Tint");
  await page.getByRole("radio", { name: /^Plain/ }).click();

  await choose(page, "Heading font", "Instrument Serif");
  await expect(
    page.getByText("Changed from the Plain style (Geist)"),
  ).toBeVisible();
  await expect(field(page, "Heading font")).toHaveAccessibleDescription(
    "Changed from the Plain style (Geist)",
  );
  await expect(publishButton(page)).toHaveText("Publish (1)");
  await expect(publishButton(page)).toHaveAccessibleName("Publish 1 change");

  await page.getByRole("radio", { name: /^Workshop/ }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Accent strength follows Workshop: Bold");
  await expect(dialog).toContainText(
    "Heading font stays Instrument Serif (your change)",
  );
  await dialog.getByRole("button", { name: "Switch", exact: true }).click();
  await expect(dialog).toBeHidden();

  await expect(field(page, "Strength")).toHaveText("Bold");
  await expect(
    page.getByText("From the Workshop style", { exact: true }),
  ).toHaveCount(2);
  await expect(field(page, "Heading font")).toHaveText("Instrument Serif");
  await publish(page);
  expect(await getSavedStyle()).toEqual({
    style: "workshop",
    accentStrength: null,
    headingFont: "instrument_serif",
    bodyFont: null,
  });

  await page
    .getByRole("button", { name: "Reset heading font to the Workshop style" })
    .click();
  await expect(field(page, "Heading font")).toHaveText("Archivo");
  await expect(field(page, "Heading font")).toBeFocused();
  await publish(page);
  expect((await getSavedStyle())?.headingFont).toBeNull();

  await choose(page, "Body font", "Newsreader");
  await page.getByRole("radio", { name: /^Zine/ }).click();
  await expect(dialog).toContainText(
    "Body font stays Newsreader (your change)",
  );
  await dialog.getByRole("button", { name: "Reset my changes too" }).click();
  await expect(field(page, "Body font")).toHaveText("Geist");
  await expect(field(page, "Heading font")).toHaveText("Instrument Serif");
  await publish(page);
  expect(await getSavedStyle()).toEqual({
    style: "zine",
    accentStrength: null,
    headingFont: null,
    bodyFont: null,
  });
});

test("a stored pick that matches the style follows it", async ({ page }) => {
  const db = createDb(getDatabaseUrl());
  try {
    await db.$client.query(
      `update skateshop.stores set style = 'plain', accent_strength = 'standard',
         heading_font = 'geist', body_font = null where slug = $1`,
      [slug],
    );
  } finally {
    await db.$client.end();
  }

  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl(`/dashboard/${slug}/storefront`));
  await expect(publishButton(page)).toBeDisabled();
  await expect(
    page.getByText("From the Plain style", { exact: true }),
  ).toHaveCount(3);

  await page.getByRole("radio", { name: /^Zine/ }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(field(page, "Heading font")).toHaveText("Instrument Serif");
  await expect(field(page, "Strength")).toHaveText("Subtle");

  await choose(page, "Strength", "Bold");
  await page.getByRole("radio", { name: /^Workshop/ }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(field(page, "Strength")).toHaveAccessibleDescription(
    "From the Workshop style",
  );
  await publish(page);
  expect(await getSavedStyle()).toEqual({
    style: "workshop",
    accentStrength: null,
    headingFont: null,
    bodyFont: null,
  });
});

test("leaving the editor with unpublished changes asks first", async ({
  page,
}) => {
  await signInAsOwner(page, await getOwnerId());
  const editorUrl = getPlatformUrl(`/dashboard/${slug}/storefront`);
  await page.goto(editorUrl);
  await choose(page, "Strength", "Tint");
  await expect(publishButton(page)).toHaveText("Publish (1)");

  const backLink = page.getByRole("link", { name: /^Back to / });
  page.once("dialog", (dialog) => dialog.dismiss());
  await backLink.click();
  await expect(page).toHaveURL(editorUrl);
  await expect(publishButton(page)).toHaveText("Publish (1)");

  await page.getByRole("button", { name: "Storefront section: Style" }).click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("menuitem", { name: "Home page" }).click();
  await expect(page).toHaveURL(editorUrl);
  await page.keyboard.press("Escape");

  page.once("dialog", (dialog) => dialog.accept());
  await backLink.click();
  await expect(page).toHaveURL(getPlatformUrl(`/dashboard/${slug}`));
});
