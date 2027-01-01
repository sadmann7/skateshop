import { expect, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";
import { saveProduct } from "@skateshop/db/catalog";
import {
  addCollectionProduct,
  saveCollection,
} from "@skateshop/db/collections";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "store-collections-e2e";

test.afterAll(async () => {
  await removeStore(slug);
});

test("a shopper browses a collection and searches the store", async ({
  page,
}) => {
  await page.goto("/s/kickflip");
  await page
    .getByRole("navigation", { name: "Collections" })
    .getByRole("link", { name: "Wheels" })
    .click();

  await expect(page).toHaveURL(/\/s\/kickflip\/collections\/wheels$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Wheels");
  await expect(
    page.getByRole("link", { name: /Street Wheels 52mm/ }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /Classic Deck/ })).toHaveCount(0);
  await expect(
    page
      .getByRole("navigation", { name: "Collections" })
      .getByRole("link", { name: "Wheels" }),
  ).toHaveAttribute("aria-current", "page");

  await page
    .getByRole("banner")
    .getByRole("button", { name: "Search", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Search" });
  await dialog.getByRole("combobox", { name: "Search the shop" }).fill("wheel");
  await dialog
    .getByRole("option", { name: "See all results for “wheel”" })
    .click();

  await expect(page).toHaveURL(/\/s\/kickflip\/search\?q=wheel$/);
  await expect(
    page.getByRole("heading", { name: "Results for “wheel”" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Street Wheels 52mm/ }),
  ).toBeVisible();
  const search = page.getByRole("searchbox", { name: "Search the shop" });
  await expect(search).toHaveValue("wheel");

  await search.fill("zzzz");
  await search.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Nothing matches “zzzz”." }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Decks" })).toBeVisible();
});

test("collection and search pages follow the store's language", async ({
  page,
}) => {
  await page.goto("/s/kickflip/es/collections/decks");
  await expect(page).toHaveURL(/\/s\/kickflip\/es\/collections\/tablas$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tablas");
  await expect(page.getByRole("link", { name: /Tabla clásica/ })).toBeVisible();

  await page.goto("/s/kickflip/es/search?q=classic");
  await expect(page.getByRole("link", { name: /Tabla clásica/ })).toBeVisible();

  await page.goto(`/s/rayo/search?q=${encodeURIComponent("لوح")}`);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("link", { name: /لوح البرق/ })).toBeVisible();

  await page.goto("/s/rayo/search?q=zzzz");
  await expect(
    page.getByRole("heading", { name: "لا شيء يطابق «zzzz»." }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "ألواح" })).toBeVisible();
});

test("an owner's edits show on the collection page right away", async ({
  page,
}) => {
  const ownerId = await getOwnerId();
  const { storeId, productId } = await createStoreWithProduct(slug, ownerId, [
    "en",
  ]);
  const db = createDb(getDatabaseUrl());
  try {
    const ledge = await saveProduct(db, storeId, null, {
      status: "active",
      locale: "en",
      name: "Ledge Wax",
      description: null,
      slug: "ledge-wax",
      variants: [{ name: "One", sku: null, price: 700, inventory: 5 }],
    });
    const wax = await saveCollection(db, storeId, null, {
      locale: "en",
      name: "Wax",
      description: "Bars for ledges and curbs.",
      slug: "wax",
    });
    if (!ledge.productId || !wax.collectionId) {
      throw new Error("Could not create the collection.");
    }
    await addCollectionProduct(db, storeId, wax.collectionId, productId);
    await addCollectionProduct(db, storeId, wax.collectionId, ledge.productId);
  } finally {
    await db.$client.end();
  }

  const storeLinks = page
    .getByRole("main")
    .getByRole("list")
    .last()
    .getByRole("link");
  await page.goto(`/s/${slug}/collections/wax`);
  await expect(storeLinks).toHaveText([/Curb Wax/, /Ledge Wax/]);

  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}/collections`));
  await page.getByRole("link", { name: "Wax" }).click();
  await page.getByRole("button", { name: "Reorder Ledge Wax" }).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Space");
  await page.getByLabel("Name", { exact: true }).fill("Wax bars");
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page.getByRole("heading", { name: "Wax bars" })).toBeVisible();

  await page.goto(getPlatformUrl(`/s/${slug}/collections/wax`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Wax bars");
  await expect(storeLinks).toHaveText([/Ledge Wax/, /Curb Wax/]);
});
