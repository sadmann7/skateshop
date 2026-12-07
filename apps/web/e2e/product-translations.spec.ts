import { expect, test } from "@playwright/test";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "translation-e2e";
const store = `/s/${slug}`;

test.afterAll(async () => {
  await removeStore(slug);
});

test("a product shows in English until its Spanish and Arabic text is saved", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const ownerId = await getOwnerId();
  const { productId } = await createStoreWithProduct(slug, ownerId, [
    "en",
    "es",
    "ar",
  ]);

  await page.goto(getPlatformUrl(`${store}/es/curb-wax`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Curb Wax");

  await signInAsOwner(page, ownerId);
  await page.goto(
    getPlatformUrl(`/dashboard/${slug}/products/${productId}?language=es`),
  );
  await expect(page.getByRole("tab", { name: /Spanish/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(
    page.getByText("Not translated yet, so Spanish shoppers"),
  ).toBeVisible();

  await page.getByLabel("Name in Spanish").fill("Cera para bordillos");
  await page.getByLabel("Coconut in Spanish").fill("Coco");
  await page.getByRole("tab", { name: /Arabic/ }).click();
  const arabicName = page.getByLabel("Name in Arabic");
  await expect(arabicName).toHaveAttribute("dir", "rtl");
  await arabicName.fill("شمع الحواف");
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Saved" }),
  ).toBeVisible();

  await page.goto(getPlatformUrl(`${store}/es`));
  await expect(
    page.getByRole("link", { name: /Cera para bordillos/ }),
  ).toBeVisible();
  await page.goto(getPlatformUrl(`${store}/es/cera-para-bordillos`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Cera para bordillos",
  );
  await expect(page.getByText("Coco", { exact: true })).toBeVisible();

  await page.goto(getPlatformUrl(`${store}/ar/curb-wax`));
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "شمع الحواف",
  );
  await expect(
    page.getByText("A hard wax bar that makes ledges and curbs slide."),
  ).toHaveAttribute("dir", "ltr");

  await page.goto(getPlatformUrl(`${store}/curb-wax`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Curb Wax");
});

test("a new product with only a Spanish name points back to the English name", async ({
  page,
}) => {
  const ownerId = await getOwnerId();
  await createStoreWithProduct(slug, ownerId, ["en", "es"]);
  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}/products/new`));

  await page.getByRole("tab", { name: /Spanish/ }).click();
  await expect(page).toHaveURL(/\?language=es$/);
  await page.getByLabel("Name in Spanish").fill("Cera nueva");
  await page.getByLabel("Price").fill("8");
  await page.getByRole("button", { name: /^Create/ }).click();

  await expect(page.getByRole("tab", { name: /English/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  const name = page.getByLabel("Name", { exact: true });
  await expect(name).toBeFocused();
  await expect(page.getByText("Name the product.")).toBeVisible();
});
