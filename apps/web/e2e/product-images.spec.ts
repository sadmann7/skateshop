import { expect, type Page, test } from "@playwright/test";
import path from "node:path";

import {
  addProductImages,
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "images-e2e";
const seedImages = path.join(
  import.meta.dirname,
  "../public/images/seed/kickflip",
);

let productId = "";

test.beforeEach(async ({ page }) => {
  const ownerId = await getOwnerId();
  const created = await createStoreWithProduct(slug, ownerId, ["en"]);
  productId = created.productId;
  await addProductImages(created.storeId, productId, [
    "/images/seed/kickflip/classic-deck-1.webp",
    "/images/seed/kickflip/classic-deck-2.webp",
  ]);
  await signInAsOwner(page, ownerId);
});

test.afterAll(async () => {
  await removeStore(slug);
});

async function getGallery(storefront: Page) {
  await storefront.goto(getPlatformUrl(`/s/${slug}/curb-wax`));
  const thumbnails = storefront.getByLabel("Choose a photo").locator("img");
  await expect(thumbnails.first()).toBeVisible();
  return thumbnails.evaluateAll((elements) =>
    elements.map(
      (element) =>
        decodeURIComponent(element.getAttribute("src") ?? "").match(
          /kickflip\/([\w-]+)\.webp/,
        )?.[1] ?? "uploaded",
    ),
  );
}

test("the storefront gallery follows an upload, a reorder and a removal", async ({
  context,
  page,
}) => {
  test.setTimeout(180_000);
  const storefront = await context.newPage();
  await page.goto(getPlatformUrl(`/dashboard/${slug}/products/${productId}`));
  const tiles = page.getByRole("list", { name: "Product images" });
  await expect(tiles.getByRole("listitem")).toHaveCount(2);
  expect(await getGallery(storefront)).toEqual([
    "classic-deck-1",
    "classic-deck-2",
  ]);

  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles(path.join(seedImages, "cruiser-complete-22-1.webp"));
  await expect(tiles.getByRole("listitem")).toHaveCount(3, { timeout: 60_000 });
  await expect
    .poll(() => getGallery(storefront))
    .toEqual(["classic-deck-1", "classic-deck-2", "uploaded"]);

  await page.getByRole("button", { name: "Reorder image 3" }).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Space");
  await expect
    .poll(() => getGallery(storefront))
    .toEqual(["uploaded", "classic-deck-1", "classic-deck-2"]);

  await page.getByRole("button", { name: /^Edit image 1/ }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remove image" })
    .click();
  await expect
    .poll(() => getGallery(storefront))
    .toEqual(["classic-deck-1", "classic-deck-2"]);
});
