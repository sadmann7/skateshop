import { expect, type Page, test } from "@playwright/test";

import {
  connectDemoStore,
  getDemoStoreProduct,
  getProductVariants,
} from "./helpers";

let variants: { id: string; name: string }[];

test.beforeAll(async () => {
  ({ variants } = await connectDemoStore());
});

function getVariant(name: string) {
  const variant = variants.find((item) => item.name === name);
  if (!variant) throw new Error(`Seeded classic-deck has no ${name}.`);
  return variant;
}

function getSize(page: Page, name: string) {
  return page.getByRole("radio", { name });
}

test("a chosen size stays in a shared link and across languages", async ({
  context,
  page,
}) => {
  await page.goto("/s/kickflip/es/tabla-clasica?utm_source=mail");
  await getSize(page, '8.25"').check();
  await expect(page).toHaveURL(/utm_source=mail&variant=/);

  const friend = await context.newPage();
  await friend.goto(page.url());
  await expect(getSize(friend, '8.25"')).toBeChecked();
  await expect(friend.getByText(/en stock/)).toBeVisible();
  await friend.close();

  await page
    .getByRole("banner")
    .getByRole("button", { name: "Idioma: Español" })
    .click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page).toHaveURL(/\/classic-deck\?utm_source=mail&variant=/);
  await expect(getSize(page, '8.25"')).toBeChecked();

  await page.getByRole("button", { name: "Add to cart", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Your cart" })).toContainText(
    '8.25"',
  );
});

test("a link to a sold out size asks for another instead of picking one", async ({
  page,
}) => {
  await page.goto(`/s/kickflip/classic-deck?variant=${getVariant('8.5"').id}`);
  await expect(page.getByText(/is sold out\. Choose another/)).toBeVisible();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  const add = page.getByRole("button", { name: "Add to cart", exact: true });
  await expect(add).toBeDisabled();

  await getSize(page, '8.0"').check();
  await expect(page.getByText(/Choose another/)).toHaveCount(0);
  await expect(add).toBeEnabled();
});

test("a link to a size the product no longer has asks for another", async ({
  page,
}) => {
  const rayo = await getDemoStoreProduct("rayo");
  const [first] = await getProductVariants(rayo.storeId, "لوح-البرق");
  await page.goto(
    `/s/rayo/${encodeURIComponent("لوح-البرق")}?variant=${getVariant('8.0"').id}`,
  );
  await expect(page.getByText(/لم يعد متاحًا/)).toBeVisible();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);

  await page.getByRole("radio").first().check();
  await expect(page).toHaveURL(new RegExp(`variant=${first!.id}`));
  await expect(page.getByText(/لم يعد متاحًا/)).toHaveCount(0);
});

async function expectAddKeepsPlace(page: Page) {
  // The sticky bar repeats this button once the form's own scrolls away.
  const add = page
    .locator("form")
    .getByRole("button", { name: "Add to cart", exact: true });
  await add.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const scrollY = await page.evaluate(() => window.scrollY);
  expect(scrollY).toBeGreaterThan(200);

  await add.click();
  const sheet = page.getByRole("dialog", { name: "Your cart" });
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  expect(await page.evaluate(() => window.scrollY)).toBeCloseTo(scrollY, -1);
}

test("adding a newly chosen size keeps the buyer's place on the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto("/s/kickflip/classic-deck");
  await getSize(page, '8.25"').check();
  await expect(page).toHaveURL(/variant=/);
  await expectAddKeepsPlace(page);
});

test("adding a size after coming back to it keeps the buyer's place", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto("/s/kickflip/classic-deck");
  await getSize(page, '8.25"').check();
  await expect(page).toHaveURL(/variant=/);

  await page
    .getByRole("banner")
    .getByRole("link", { name: "Kickflip Supply" })
    .click();
  await expect(page).toHaveURL(/\/s\/kickflip$/);
  await page.goBack();
  await expect(getSize(page, '8.25"')).toBeChecked();
  await expectAddKeepsPlace(page);
});

test("a size can still be chosen after losing the connection", async ({
  context,
  page,
}) => {
  await page.goto("/s/kickflip/classic-deck");
  await getSize(page, '8.25"').check();
  await expect(page).toHaveURL(/variant=/);

  await context.setOffline(true);
  await getSize(page, '8.0"').check();
  await expect(page).toHaveURL(new RegExp(`variant=${getVariant('8.0"').id}`));
  await expect(getSize(page, '8.0"')).toBeChecked();
});
