import { expect, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";
import { saveProduct } from "@skateshop/db/catalog";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "home-sections-e2e";

test.afterAll(async () => {
  await removeStore(slug);
});

async function addProduct(storeId: string, name: string, handle: string) {
  const db = createDb(getDatabaseUrl());
  try {
    const result = await saveProduct(db, storeId, null, {
      status: "active",
      locale: "en",
      name,
      description: null,
      slug: handle,
      variants: [{ name: "One", sku: null, price: 1200, inventory: 10 }],
    });
    if (!result.productId) throw new Error(`Could not create ${name}.`);
    return result.productId;
  } finally {
    await db.$client.end();
  }
}

test("an owner adds, configures, reorders, hides and publishes home page sections across languages", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const ownerId = await getOwnerId();
  const { storeId } = await createStoreWithProduct(slug, ownerId, ["en", "es"]);
  await addProduct(storeId, "Ledge Wax", "ledge-wax");

  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}/storefront/home`));

  const sectionList = page.getByRole("list", { name: "Home page sections" });
  const backToSections = page.getByRole("button", {
    name: /^Back to sections/,
  });
  const published = page.getByRole("status").filter({ hasText: /^Published$/ });
  await expect(sectionList.getByRole("listitem")).toHaveCount(2);

  await page.getByRole("button", { name: "Add section" }).first().click();
  await page.getByRole("menuitem", { name: /Announcement bar/ }).click();
  await expect(backToSections).toBeFocused();
  await page
    .getByLabel("Text", { exact: true })
    .fill("Free shipping over $75.");
  await expect(
    page.getByText(/Español has no text yet, so buyers reading Spanish/),
  ).toBeVisible();
  await backToSections.click();
  await expect(
    sectionList.getByRole("button", { name: /^Announcement bar/ }),
  ).toBeFocused();

  await page.getByRole("button", { name: "Add section" }).first().click();
  await page.getByRole("menuitem", { name: /Featured products/ }).click();
  await page.getByLabel("Heading", { exact: true }).fill("New this week");

  const picker = page.getByLabel("Products", { exact: true });
  await picker.fill("Ledge");
  await page.getByRole("option", { name: "Ledge Wax" }).click();
  await picker.fill("Curb");
  await page.getByRole("option", { name: "Curb Wax" }).click();
  await backToSections.click();

  await page.getByRole("button", { name: "Add section" }).first().click();
  await page.getByRole("menuitem", { name: /Image with text/ }).click();
  await page.getByLabel("Heading", { exact: true }).fill("Pressed in Ohio");
  await page
    .getByLabel("Text", { exact: true })
    .fill("Seven plies of Canadian maple.");
  await page.getByLabel("Button label", { exact: true }).fill("Shop all");
  await page.getByLabel("Link", { exact: true }).fill("/search");
  await page.getByRole("radio", { name: "Image right" }).click();
  await backToSections.click();

  await page.getByRole("button", { name: "Add section" }).first().click();
  await page.getByRole("menuitem", { name: /Rich text/ }).click();
  await page.getByLabel("Heading", { exact: true }).fill("Our story");
  await page
    .getByLabel("Text", { exact: true })
    .fill("Made by skaters since 2020.");
  await page
    .getByRole("region", { name: "Section settings" })
    .getByRole("button", { name: "Hide" })
    .click();
  await backToSections.click();
  await expect(sectionList.getByText("Hidden", { exact: true })).toBeVisible();

  const featuredHandle = sectionList.getByRole("button", {
    name: "Reorder Featured products",
  });
  await featuredHandle.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Space");

  await expect(
    page.getByRole("button", { name: /^Publish \d+ changes$/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Publish/ }).click();
  await expect(published).toBeVisible();

  await page.reload();
  await expect(sectionList.getByRole("listitem")).toHaveCount(6);
  const items = sectionList.getByRole("listitem");
  await expect(items.nth(0)).toContainText("Announcement bar");
  await expect(items.nth(1)).toContainText("Cover");
  await expect(items.nth(2)).toContainText("Featured products");
  await expect(items.nth(3)).toContainText("Product grid");
  await expect(items.nth(4)).toContainText("Image with text");
  await expect(items.nth(5)).toContainText("Rich text");
  await expect(items.nth(5)).toContainText("Hidden");

  await page.goto(getPlatformUrl(`/s/${slug}`));
  const announcement = page.getByRole("region", { name: "Announcement" });
  await expect(announcement).toContainText("Free shipping over $75.");
  const announcementBox = await announcement.boundingBox();
  const headerBox = await page.getByRole("banner").boundingBox();
  expect(announcementBox && headerBox && announcementBox.y < headerBox.y).toBe(
    true,
  );

  await expect(
    page.getByRole("heading", { name: "New this week" }),
  ).toBeVisible();
  const featuredSection = page.locator("section", {
    has: page.getByRole("heading", { name: "New this week" }),
  });
  await expect(featuredSection.getByRole("link")).toHaveText([
    /Ledge Wax/,
    /Curb Wax/,
  ]);
  await expect(
    featuredSection.getByRole("combobox", { name: "Sort" }),
  ).toHaveCount(0);

  await expect(
    page.getByRole("heading", { name: "Pressed in Ohio" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Shop all" })).toHaveAttribute(
    "href",
    `/s/${slug}/search`,
  );
  await expect(page.getByRole("heading", { name: "Our story" })).toHaveCount(0);

  await page.goto(getPlatformUrl(`/s/${slug}/es`));
  await expect(page.getByRole("region", { name: "Anuncio" })).toContainText(
    "Free shipping over $75.",
  );

  await page.goto(getPlatformUrl(`/dashboard/${slug}/storefront/home`));
  await sectionList.getByRole("button", { name: /^Announcement bar/ }).click();
  await expect(backToSections).toBeFocused();
  await page.getByRole("tab", { name: /Español/ }).click();
  await page
    .getByLabel("Text", { exact: true })
    .fill("Envío gratis desde $75.");
  await backToSections.click();
  await sectionList.getByRole("button", { name: "Show Rich text" }).click();
  await page.getByRole("button", { name: /^Publish/ }).click();
  await expect(published).toBeVisible();

  await page.goto(getPlatformUrl(`/s/${slug}/es`));
  await expect(page.getByRole("region", { name: "Anuncio" })).toContainText(
    "Envío gratis desde $75.",
  );
  await expect(page.getByRole("heading", { name: "Our story" })).toBeVisible();

  await page.goto(getPlatformUrl(`/dashboard/${slug}/storefront/home`));
  await sectionList.getByRole("button", { name: /^Rich text/ }).click();
  const deleteButton = page
    .getByRole("region", { name: "Section settings" })
    .getByRole("button", { name: "Delete" });
  await deleteButton.focus();
  await page.keyboard.press("Enter");
  await expect(sectionList.getByRole("listitem")).toHaveCount(5);
  await expect(
    sectionList.getByRole("button", { name: /^Image with text/ }),
  ).toBeFocused();
});
