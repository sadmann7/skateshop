import { expect, test } from "@playwright/test";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "store-nav-e2e";

test.afterAll(async () => {
  await removeStore(slug);
});

test("an owner writes translated pages, configures navigation and social links, and shoppers browse them", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const ownerId = await getOwnerId();
  await createStoreWithProduct(slug, ownerId, ["en", "es"]);

  await signInAsOwner(page, ownerId);

  await page.goto(getPlatformUrl(`/dashboard/${slug}/storefront/pages`));
  await expect(
    page.getByRole("heading", { name: "Write your first page" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "New page" }).first().click();

  await page.getByLabel("Title", { exact: true }).fill("Shipping");
  await expect(page.getByLabel("URL", { exact: true })).toHaveValue("shipping");

  const editor = page.getByRole("textbox", { name: "Content" });
  await editor.click();
  await page.keyboard.type("Orders ship within two working days.");

  await page.getByRole("tab", { name: /Spanish/ }).click();
  await page.getByLabel("Title in Spanish").fill("Envíos");
  await expect(page.getByLabel("URL in Spanish")).toHaveValue("envios");
  const esEditor = page.getByRole("textbox", { name: "Content in Spanish" });
  await esEditor.click();
  await page.keyboard.type("Los pedidos salen en dos días hábiles.");

  await page.getByText("Link from the footer’s Help column").click();
  await page.getByRole("button", { name: "Save" }).first().click();
  await page.waitForURL(/\/storefront\/pages\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Shipping" })).toBeVisible();

  await page.goto(getPlatformUrl(`/dashboard/${slug}/storefront/navigation`));
  await expect(page.getByRole("heading", { name: "Navigation" })).toBeVisible();

  await page.getByRole("button", { name: "Add link" }).first().click();
  await page.getByLabel("Header link 1 label").fill("Shop all");
  await page.getByLabel("Header link 1 URL").fill("/");

  await page.getByRole("button", { name: "Add link" }).first().click();
  await page.getByLabel("Header link 2 label").fill("Shipping");
  await page.getByLabel("Header link 2 URL").fill("/pages/shipping");

  await page.getByRole("button", { name: "Add link" }).first().click();
  await page.getByLabel("Header link 3 label").fill("Hidden Promo");
  await page.getByLabel("Header link 3 URL").fill("/search");
  await page.getByRole("button", { name: "Hide Hidden Promo" }).click();

  await expect(
    page.getByRole("button", { name: "Pick link target" }).first(),
  ).toBeVisible();
  await page.getByLabel("Instagram").fill("instagram.com/skateshopdemo");
  await page.getByRole("button", { name: "Publish" }).first().click();
  await expect(
    page.getByRole("status").filter({ hasText: "Published." }).first(),
  ).toBeVisible();

  await page.goto(getPlatformUrl(`/s/${slug}`));
  const headerNav = page.getByRole("navigation", { name: "Store navigation" });
  await expect(headerNav.getByRole("link", { name: "Shop all" })).toBeVisible();
  await expect(headerNav.getByRole("link", { name: "Shipping" })).toBeVisible();
  await expect(
    headerNav.getByRole("link", { name: "Hidden Promo" }),
  ).toHaveCount(0);

  const footer = page.locator("footer");
  await expect(
    footer.getByRole("link", { name: "IG, Instagram" }),
  ).toHaveAttribute("href", "https://instagram.com/skateshopdemo");
  await expect(footer.getByRole("link", { name: "Shipping" })).toBeVisible();

  await headerNav.getByRole("link", { name: "Shipping" }).click();
  await expect(page).toHaveURL(/\/s\/store-nav-e2e\/pages\/shipping$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Shipping");
  await expect(
    page.getByText("Orders ship within two working days."),
  ).toBeVisible();

  await page.goto(getPlatformUrl(`/s/${slug}/es/pages/shipping`));
  await expect(page).toHaveURL(/\/s\/store-nav-e2e\/es\/pages\/envios$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Envíos");
  await expect(
    page.getByText("Los pedidos salen en dos días hábiles."),
  ).toBeVisible();

  const sitemapRes = await page.request.get(
    getPlatformUrl(`/s/${slug}/sitemap.xml`),
  );
  expect(sitemapRes.status()).toBe(200);
  const sitemapXml = await sitemapRes.text();
  expect(sitemapXml).toContain("/pages/shipping");
  expect(sitemapXml).toContain("/es/pages/envios");
  expect(sitemapXml).toContain('hreflang="es"');
});
