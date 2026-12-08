import { expect, type Page, test } from "@playwright/test";

import {
  addProductImages,
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  getProductStatus,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "detail-e2e";
const images = [
  "/images/seed/kickflip/classic-deck-1.webp",
  "/images/seed/kickflip/classic-deck-2.webp",
  "/images/seed/kickflip/classic-deck-3.webp",
];

let productId = "";

test.beforeEach(async ({ page }) => {
  const ownerId = await getOwnerId();
  const created = await createStoreWithProduct(slug, ownerId, ["en"]);
  productId = created.productId;
  await addProductImages(created.storeId, productId, images);
  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}/products/${productId}`));
});

test.afterAll(async () => {
  await removeStore(slug);
});

function getImageOrder(page: Page) {
  return page
    .getByRole("list", { name: "Product images" })
    .locator("img")
    .evaluateAll((elements) =>
      elements.map((element) => {
        const src = element.getAttribute("src") ?? "";
        return decodeURIComponent(src).match(/classic-deck-\d/)?.[0];
      }),
    );
}

test("the keyboard moves an image and the order stays after a reload", async ({
  page,
}) => {
  await expect
    .poll(() => getImageOrder(page))
    .toEqual(["classic-deck-1", "classic-deck-2", "classic-deck-3"]);

  const handle = page.getByRole("button", { name: "Reorder image 3" });
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(handle).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Space");

  await expect
    .poll(() => getImageOrder(page))
    .toEqual(["classic-deck-3", "classic-deck-1", "classic-deck-2"]);
  await expect(
    page.getByRole("button", { name: "Reorder image 1" }),
  ).toBeFocused();
  await expect(
    page.getByRole("list", { name: "Product images" }),
  ).not.toHaveAttribute("aria-busy", "true");

  await page.reload();
  await expect
    .poll(() => getImageOrder(page))
    .toEqual(["classic-deck-3", "classic-deck-1", "classic-deck-2"]);
});

test("Escape puts a picked up image back", async ({ page }) => {
  const handle = page.getByRole("button", { name: "Reorder image 1" });
  await handle.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");

  await expect(handle).toHaveAttribute("aria-pressed", "false");
  await expect
    .poll(() => getImageOrder(page))
    .toEqual(["classic-deck-1", "classic-deck-2", "classic-deck-3"]);
});

test("archiving keeps unsaved edits, even invalid ones", async ({ page }) => {
  const name = page.getByLabel("Name", { exact: true });
  await name.fill("");
  await page.getByLabel("Price for Original").fill("abc");
  await expect(page.getByRole("status").first()).toHaveText("Unsaved changes");

  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Archive product…" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(
    "Your unsaved changes stay in the editor.",
  );
  await dialog.getByRole("button", { name: "Archive product" }).click();

  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("complementary", { name: "Product details" }),
  ).toContainText("Archived");
  await expect.poll(() => getProductStatus(productId)).toBe("archived");
  await expect(name).toHaveValue("");
  await expect(page.getByLabel("Price for Original")).toHaveValue("abc");
  await expect(page.getByRole("status").first()).toHaveText("Unsaved changes");

  await page.getByRole("button", { name: "Unarchive as draft" }).click();
  await expect.poll(() => getProductStatus(productId)).toBe("draft");
  await expect(name).toHaveValue("");
});
