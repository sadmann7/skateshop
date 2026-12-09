import { expect, type Locator, type Page, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";
import {
  addCollectionProduct,
  getOwnerCollection,
  listOwnerCollections,
  saveCollection,
} from "@skateshop/db/collections";

import {
  addStoreProduct,
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "collection-reorder-e2e";

let storeId = "";
let collectionId = "";

async function withDb<T>(run: (db: ReturnType<typeof createDb>) => Promise<T>) {
  const db = createDb(getDatabaseUrl());
  try {
    return await run(db);
  } finally {
    await db.$client.end();
  }
}

async function createCollection(name: string, handle: string) {
  const result = await withDb((db) =>
    saveCollection(db, storeId, null, {
      locale: "en",
      name,
      description: null,
      slug: handle,
    }),
  );
  if (!result.collectionId) throw new Error(`Could not create ${name}.`);
  return result.collectionId;
}

function savedProductOrder() {
  return withDb(async (db) => {
    const collection = await getOwnerCollection(
      db,
      storeId,
      collectionId,
      "en",
    );
    return collection?.products.map((product) => product.name) ?? [];
  });
}

function savedCollectionOrder() {
  return withDb(async (db) =>
    (await listOwnerCollections(db, storeId, "en")).map((item) => item.name),
  );
}

function productRows(page: Page) {
  return page
    .getByRole("list", { name: "Products in this collection" })
    .getByRole("listitem")
    .getByRole("link");
}

async function dragTo(page: Page, handle: Locator, target: Locator) {
  await target.evaluate((element) =>
    element.scrollIntoView({ block: "center" }),
  );
  const from = await handle.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error("The rows have no layout.");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, to.y + 4, { steps: 20 });
  await page.mouse.up();
}

test.beforeAll(async () => {
  const ownerId = await getOwnerId();
  ({ storeId } = await createStoreWithProduct(slug, ownerId, ["en"]));
  const names = ["Ledge Wax", "Grip Tape", "Bearings"];
  for (const name of names) {
    await addStoreProduct(storeId, {
      status: "active",
      locale: "en",
      name,
      description: null,
      slug: name.toLowerCase().replace(" ", "-"),
      variants: [{ name: "One", sku: null, price: 700, inventory: 5 }],
    });
  }
  collectionId = await createCollection("Wax", "wax");
  await createCollection("Decks", "decks");
  await createCollection("Wheels", "wheels");
  const products = await withDb((db) =>
    db.query.products.findMany({
      columns: { id: true, createdAt: true },
      where: (table, { eq }) => eq(table.storeId, storeId),
      orderBy: (table, { asc }) => [asc(table.createdAt)],
    }),
  );
  for (const product of products) {
    await withDb((db) =>
      addCollectionProduct(db, storeId, collectionId, product.id),
    );
  }
});

test.afterAll(async () => {
  await removeStore(slug);
});

test("an owner drags a product to the top of a collection", async ({
  page,
}) => {
  await signInAsOwner(page, await getOwnerId());
  await page.goto(
    getPlatformUrl(`/dashboard/${slug}/collections/${collectionId}`),
  );
  await expect(productRows(page)).toHaveText([
    "Curb Wax",
    "Ledge Wax",
    "Grip Tape",
    "Bearings",
  ]);

  await dragTo(
    page,
    page.getByRole("button", { name: "Reorder Bearings" }),
    page.getByRole("button", { name: "Reorder Curb Wax" }),
  );

  await expect(productRows(page)).toHaveText([
    "Bearings",
    "Curb Wax",
    "Ledge Wax",
    "Grip Tape",
  ]);
  await expect
    .poll(savedProductOrder)
    .toEqual(["Bearings", "Curb Wax", "Ledge Wax", "Grip Tape"]);
  await expect(page.getByText(/Reload the page and try again/)).toBeHidden();
  await page.reload();
  await expect(productRows(page)).toHaveText([
    "Bearings",
    "Curb Wax",
    "Ledge Wax",
    "Grip Tape",
  ]);
});

test("an owner reorders a collection's products and the collections with the keyboard", async ({
  page,
}) => {
  await signInAsOwner(page, await getOwnerId());
  await page.goto(
    getPlatformUrl(`/dashboard/${slug}/collections/${collectionId}`),
  );
  const before = await savedProductOrder();
  const [first, ...rest] = before;
  if (!first) throw new Error("The collection is empty.");

  await page.getByRole("button", { name: `Reorder ${first}` }).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("End");
  await page.keyboard.press("Space");

  const expected = [...rest, first];
  await expect(productRows(page)).toHaveText(expected);
  await expect(
    page.getByRole("button", { name: `Reorder ${first}` }),
  ).toBeFocused();
  await expect.poll(savedProductOrder).toEqual(expected);
  await expect(page.getByText(/Reload the page and try again/)).toBeHidden();
  await page.reload();
  await expect(productRows(page)).toHaveText(expected);

  await page.goto(getPlatformUrl(`/dashboard/${slug}/collections`));
  const collectionRows = page
    .getByRole("list", { name: "Collections" })
    .getByRole("listitem")
    .getByRole("link");
  await expect(collectionRows).toHaveText(["Wax", "Decks", "Wheels"]);
  await page.getByRole("button", { name: "Reorder Wheels" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(collectionRows).toHaveText(["Wax", "Wheels", "Decks"]);
  await expect.poll(savedCollectionOrder).toEqual(["Wax", "Wheels", "Decks"]);
  await expect(page.getByText(/Reload the page and try again/)).toBeHidden();
  await page.reload();
  await expect(collectionRows).toHaveText(["Wax", "Wheels", "Decks"]);
});
