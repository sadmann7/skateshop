import { expect, test } from "@playwright/test";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  insertOrderForVariant,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "options-e2e";
const store = `/s/${slug}`;

test.afterAll(async () => {
  await removeStore(slug);
});

test("options turn variants into values, generate rows and translate the storefront", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const ownerId = await getOwnerId();
  const { storeId, productId } = await createStoreWithProduct(slug, ownerId, [
    "en",
    "es",
  ]);
  await insertOrderForVariant(storeId, productId, "Original");

  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}/products/${productId}`));
  const rows = page.getByRole("group", { name: /^Variant \d/ });
  await expect(rows).toHaveCount(2);

  await page
    .getByRole("button", { name: "Add options like size or color" })
    .click();
  const optionName = page.getByRole("textbox", {
    name: "Option 1 name",
    exact: true,
  });
  await expect(optionName).toBeFocused();
  await optionName.fill("Scent");
  await expect(page.getByLabel("Scent value 1")).toHaveValue("Original");
  await expect(page.getByLabel("Scent value 2")).toHaveValue("Coconut");
  await expect(
    page.getByRole("button", {
      name: "An ordered variant uses Original, so it can't be removed",
    }),
  ).toHaveAttribute("aria-disabled", "true");

  const addScent = page.getByLabel("Add a Scent value");
  await addScent.fill("Mint");
  await addScent.press("Enter");
  await expect(addScent).toBeFocused();
  await expect(rows).toHaveCount(3);

  await page.getByRole("button", { name: "Add another option" }).click();
  await page
    .getByRole("textbox", { name: "Option 2 name", exact: true })
    .fill("Size");
  const addSize = page.getByLabel("Add a Size value");
  await addSize.fill("Small");
  await addSize.press("Enter");
  await addSize.fill("Large");
  await addSize.press("Enter");
  await expect(rows).toHaveCount(6);
  await page.getByRole("button", { name: "Remove Large" }).click();
  await expect(addSize).toBeFocused();
  await expect(rows).toHaveCount(3);
  await expect(page.getByLabel("Price for Mint / Small")).toHaveValue("9.00");
  await page.getByLabel("Stock for Mint / Small").fill("4");

  await page.getByRole("tab", { name: /Spanish/ }).click();
  await page.getByLabel("Name in Spanish", { exact: true }).fill("Cera");
  await page.getByLabel("Scent name in Spanish").fill("Aroma");
  await page.getByLabel("Coconut in Spanish").fill("Coco");
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Saved" }),
  ).toBeVisible();

  await page.reload();
  await expect(rows).toHaveCount(3);
  await expect(page.getByLabel("Price for Original / Small")).toHaveValue(
    "8.00",
  );

  await page.goto(getPlatformUrl(`${store}/es/cera`));
  await expect(page.getByText("Aroma / Size")).toBeVisible();
  await expect(page.getByText("Coco / Small", { exact: true })).toBeVisible();
  await expect(page.getByText("Mint / Small", { exact: true })).toBeVisible();
});

test("option chips keep their size on hover, select and focus", async ({
  page,
}) => {
  await page.goto(getPlatformUrl("/s/kickflip/classic-deck"));
  const chips = page.getByRole("radiogroup").locator("label");
  await expect(chips).toHaveCount(3);
  const soldOut = page.getByRole("radio", { name: '8.5"' });
  await expect(soldOut).toBeDisabled();
  await expect(soldOut).toHaveCSS("opacity", "0");

  function measure() {
    return chips.evaluateAll((labels) =>
      labels.map((label) => {
        const box = label.getBoundingClientRect();
        const text = label.querySelector("bdi")?.getBoundingClientRect();
        return {
          box: [box.x, box.y, box.width, box.height],
          text: [text?.x, text?.y, text?.width, text?.height],
          border: getComputedStyle(label).borderTopWidth,
        };
      }),
    );
  }

  await page.mouse.move(0, 0);
  const rest = await measure();
  expect(new Set(rest.map((chip) => chip.border)).size).toBe(1);

  await chips.nth(1).hover();
  expect(await measure()).toEqual(rest);

  await chips.nth(2).hover();
  expect(await measure()).toEqual(rest);

  await chips.nth(1).click();
  await expect(page.getByRole("radio", { name: '8.25"' })).toBeChecked();
  await page.mouse.move(0, 0);
  expect(await measure()).toEqual(rest);

  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("radio", { name: '8.0"' })).toBeFocused();
  expect(await measure()).toEqual(rest);
});
