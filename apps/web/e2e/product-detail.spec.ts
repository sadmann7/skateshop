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
let storeId = "";

test.beforeEach(async ({ page }) => {
  const ownerId = await getOwnerId();
  const created = await createStoreWithProduct(slug, ownerId, ["en"]);
  productId = created.productId;
  storeId = created.storeId;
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
        return decodeURIComponent(src).match(/kickflip\/([\w-]+)\.webp/)?.[1];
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

test("ArrowDown moves an image to the tile right under it", async ({
  page,
}) => {
  await addProductImages(storeId, productId, [
    "/images/seed/kickflip/pro-deck-1.webp",
    "/images/seed/kickflip/pro-deck-2.webp",
    "/images/seed/kickflip/pro-deck-3.webp",
    "/images/seed/kickflip/mini-deck-75-1.webp",
  ]);
  await page.reload();
  const list = page.getByRole("list", { name: "Product images" });
  const tops = await list
    .getByRole("listitem")
    .evaluateAll((items) => items.map((item) => item.getBoundingClientRect()));
  const columns = tops.filter((rect) => rect.top === tops[0]?.top).length;

  const handle = page.getByRole("button", { name: "Reorder image 2" });
  await handle.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");

  const moved = page.getByRole("button", {
    name: `Reorder image ${columns + 2}`,
  });
  await expect(moved).toBeFocused();
  await expect(list).not.toHaveAttribute("aria-busy", "true");
  const [before, after] = await Promise.all([
    list.getByRole("listitem").nth(1).boundingBox(),
    list
      .getByRole("listitem")
      .nth(columns + 1)
      .boundingBox(),
  ]);
  expect(after?.x).toBe(before?.x);
  await expect
    .poll(async () => (await getImageOrder(page))[columns + 1])
    .toBe("classic-deck-2");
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
