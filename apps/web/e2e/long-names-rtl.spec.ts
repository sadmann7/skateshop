import { expect, type Locator, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";

import {
  addStoreProduct,
  createStoreWithProduct,
  getOwnerId,
  removeStore,
  setStoreNavigation,
} from "./helpers";

const slug = "long-names-rtl-e2e";
const storeName = "Copenhagen Street Skateboarding Supply Company";
const productName = "Limited Edition Seven Ply Canadian Maple Street Deck";
const mixedName = "Vans حذاء تزلج للشارع";

test.beforeAll(async () => {
  const { storeId, productId } = await createStoreWithProduct(
    slug,
    await getOwnerId(),
    ["en"],
  );
  const db = createDb(getDatabaseUrl());
  try {
    await db.$client.query("delete from skateshop.products where id = $1", [
      productId,
    ]);
    await db.$client.query(
      `update skateshop.stores
       set name = $2, default_locale = 'ar', locales = '{ar,en}',
         accent_color = '#008236', accent_strength = 'bold',
         country = 'us', currency = 'usd', can_accept_payments = true
       where id = $1`,
      [storeId, storeName],
    );
  } finally {
    await db.$client.end();
  }
  for (const [name, productSlug] of [
    [productName, "deck"],
    [`${productName} Two`, "deck-two"],
    [mixedName, "shoes"],
  ] as const) {
    await addStoreProduct(storeId, {
      status: "active",
      locale: "ar",
      name,
      description: "A deck.",
      slug: productSlug,
      variants: [{ name: "One size", sku: null, price: 5999, inventory: 5 }],
    });
  }
  await setStoreNavigation(storeId, {
    headerLinks: [
      {
        label: "Skateboarding workshops and weekend lessons",
        targetKind: "path",
        url: "/",
      },
    ],
    footerColumns: [],
    socialLinks: [],
  });
});

test.afterAll(async () => {
  await removeStore(slug);
});

async function expectStartVisible(name: Locator) {
  await expect(name).toBeVisible();
  const { isTruncated, isStartShown } = await name.evaluate((node) => {
    const range = document.createRange();
    const text = document
      .createTreeWalker(node, NodeFilter.SHOW_TEXT)
      .nextNode()!;
    range.setStart(text, 0);
    range.setEnd(text, 1);
    const first = range.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    return {
      isTruncated: node.scrollWidth > node.clientWidth,
      isStartShown: first.left >= box.left - 1 && first.right <= box.right + 1,
    };
  });
  expect(isTruncated).toBe(true);
  expect(isStartShown).toBe(true);
}

test("long English names keep their start on an Arabic store's phone pages", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/s/${slug}`, { waitUntil: "networkidle" });
  await expectStartVisible(page.getByRole("banner").getByText(storeName));
  await expectStartVisible(
    page.getByRole("main").getByText(productName, { exact: true }),
  );

  await page.getByRole("banner").getByRole("button").first().click();
  const menu = page.getByRole("dialog");
  await expectStartVisible(menu.getByRole("link").getByText(storeName));
  await page.setViewportSize({ width: 320, height: 568 });
  await expectStartVisible(menu.getByText(/^Skateboarding workshops/));

  await page.goto(`/s/${slug}/deck`, { waitUntil: "networkidle" });
  await expectStartVisible(page.getByText(`${productName} Two`));
  await page.locator("footer").scrollIntoViewIfNeeded();
  await expectStartVisible(
    page.locator("[data-sticky-buy-bar]").locator(".truncate"),
  );
});

for (const store of ["kickflip", "rayo"]) {
  test(`${store}'s header shows its whole name at 320px with 150% text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`/s/${store}`);
    await page.addStyleTag({ content: "html { font-size: 150% !important }" });
    const hiddenSize = await page
      .getByRole("banner")
      .getByText(/^(Kickflip Supply|Rayo Skate)$/)
      .evaluate((name) => ({
        width: name.scrollWidth - name.clientWidth,
        height: name.scrollHeight - name.clientHeight,
      }));
    expect(hiddenSize).toEqual({ width: 0, height: 0 });
  });
}

test("long English names keep their start in the desktop header and search", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/s/${slug}`, { waitUntil: "networkidle" });
  const banner = page.getByRole("banner");
  await expectStartVisible(banner.getByText(storeName));
  await expectStartVisible(banner.getByText(/^Skateboarding workshops/));

  await page.keyboard.press("/");
  const search = page.getByRole("dialog");
  await search.getByRole("combobox").fill("deck");
  const name = search
    .getByRole("option")
    .getByText(productName, { exact: true });
  await expect(name).toBeVisible();
  const gapToThumbnail = await name.evaluate(
    (node) =>
      node.previousElementSibling!.getBoundingClientRect().left -
      node.getBoundingClientRect().right,
  );
  expect(gapToThumbnail).toBeLessThan(20);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectStartVisible(name);
});

test("long English names saved as Arabic text keep their start on the English page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/s/${slug}/en`, { waitUntil: "networkidle" });
  await expectStartVisible(
    page.getByRole("main").getByText(productName, { exact: true }),
  );
  await page.getByRole("banner").getByRole("button").first().click();
  await page.setViewportSize({ width: 320, height: 568 });
  await expectStartVisible(
    page.getByRole("dialog").getByText(/^Skateboarding workshops/),
  );

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/s/${slug}/en`, { waitUntil: "networkidle" });
  await expectStartVisible(
    page.getByRole("banner").getByText(/^Skateboarding workshops/),
  );
});

test("an Arabic name that starts with a brand still reads right to left", async ({
  page,
}) => {
  await page.goto(`/s/${slug}`, { waitUntil: "networkidle" });
  await expect(
    page.getByRole("main").getByText(mixedName, { exact: true }),
  ).toHaveCSS("direction", "rtl");
});

test("the logo tile in the phone menu shows the store's color", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/s/${slug}`, { waitUntil: "networkidle" });
  await page.getByRole("banner").getByRole("button").first().click();
  await expect(
    page.getByRole("dialog").getByText("C", { exact: true }),
  ).toHaveCSS("background-color", "rgb(0, 130, 54)");
});
