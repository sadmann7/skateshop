import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";

import {
  cancelOrder,
  getCheckoutStore,
  getCheckoutVariant,
  getOrderBySession,
  listPendingCheckouts,
  markOrderPaid,
  reserveOrder,
} from "./checkout.ts";
import { orders, products, stores, variants } from "./schema/index.ts";
import { getStoreBySlug } from "./storefront.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

async function storeBySlug(slug: string) {
  const store = await getStoreBySlug(db, slug);
  assert.ok(store);
  return store;
}

async function storeVariants(storeId: string) {
  return db
    .select({
      id: variants.id,
      productId: variants.productId,
      inventory: variants.inventory,
    })
    .from(variants)
    .where(eq(variants.storeId, storeId))
    .orderBy(variants.inventory);
}

async function inventoryOf(variantId: string) {
  const [row] = await db
    .select({ inventory: variants.inventory })
    .from(variants)
    .where(eq(variants.id, variantId));
  return row?.inventory;
}

function item(variantId: string, quantity: number) {
  return {
    variantId,
    productName: "Classic Deck",
    variantName: "8.0",
    unitPrice: 6000,
    quantity,
  };
}

async function reserve(
  storeId: string,
  sessionId: string,
  items: ReturnType<typeof item>[],
) {
  return reserveOrder(db, {
    id: randomUUID(),
    storeId,
    stripeAccountId: "acct_kickflip",
    stripeCheckoutSessionId: sessionId,
    locale: "en",
    currency: "usd",
    items,
  });
}

const payment = (sessionId: string) => ({
  sessionId,
  email: "buyer@example.com",
  total: 6000,
  stripePaymentIntentId: `pi_${sessionId}`,
  shippingAddress: null,
});

before(async () => {
  await db
    .update(stores)
    .set({ stripeAccountId: "acct_kickflip" })
    .where(eq(stores.slug, "kickflip"));
  await db
    .update(stores)
    .set({ stripeAccountId: "acct_rayo" })
    .where(eq(stores.slug, "rayo"));
});

describe("getCheckoutVariant", () => {
  test("names the variant in the requested locale, falling back to the default", async () => {
    const store = await storeBySlug("kickflip");
    const [variant] = await storeVariants(store.id);
    assert.ok(variant);

    const english = await getCheckoutVariant(db, store, "en", variant.id);
    const spanish = await getCheckoutVariant(db, store, "es", variant.id);
    const french = await getCheckoutVariant(db, store, "fr", variant.id);
    assert.ok(english && spanish && french);
    assert.notEqual(spanish.productName, english.productName);
    assert.equal(french.productName, english.productName);
  });

  test("won't sell another store's variant or a draft product", async () => {
    const kickflip = await storeBySlug("kickflip");
    const rayo = await storeBySlug("rayo");
    const [rayoVariant] = await storeVariants(rayo.id);
    assert.ok(rayoVariant);
    assert.equal(
      await getCheckoutVariant(db, kickflip, "en", rayoVariant.id),
      undefined,
    );

    await db
      .update(products)
      .set({ status: "draft" })
      .where(eq(products.id, rayoVariant.productId));
    assert.equal(
      await getCheckoutVariant(db, rayo, "en", rayoVariant.id),
      undefined,
    );
    await db
      .update(products)
      .set({ status: "active" })
      .where(eq(products.id, rayoVariant.productId));
  });
});

describe("reserveOrder", () => {
  test("holds stock and records a pending order", async () => {
    const store = await storeBySlug("kickflip");
    const variant = (await storeVariants(store.id)).at(-1);
    assert.ok(variant);

    assert.equal(
      await reserve(store.id, "cs_hold", [item(variant.id, 2)]),
      true,
    );
    assert.equal(await inventoryOf(variant.id), variant.inventory - 2);

    const order = await getOrderBySession(db, store.id, "cs_hold");
    assert.equal(order?.status, "pending");
    assert.equal(order?.total, 12000);
    assert.equal(order?.items.length, 1);
  });

  test("holds nothing when any item is short", async () => {
    const store = await storeBySlug("kickflip");
    const stock = await storeVariants(store.id);
    const soldOut = stock.find((variant) => variant.inventory === 0);
    const inStock = stock.at(-1);
    assert.ok(soldOut && inStock);

    assert.equal(
      await reserve(store.id, "cs_short", [
        item(inStock.id, 1),
        item(soldOut.id, 1),
      ]),
      false,
    );
    assert.equal(await inventoryOf(inStock.id), inStock.inventory);
    assert.equal(await getOrderBySession(db, store.id, "cs_short"), undefined);
  });

  test("won't hold another store's stock", async () => {
    const kickflip = await storeBySlug("kickflip");
    const rayo = await storeBySlug("rayo");
    const rayoVariant = (await storeVariants(rayo.id)).at(-1);
    assert.ok(rayoVariant);

    assert.equal(
      await reserve(kickflip.id, "cs_cross", [item(rayoVariant.id, 1)]),
      false,
    );
    assert.equal(await inventoryOf(rayoVariant.id), rayoVariant.inventory);
  });
});

describe("markOrderPaid", () => {
  test("pays the order once, and only for the store's own account", async () => {
    const store = await storeBySlug("kickflip");
    const variant = (await storeVariants(store.id)).at(-1);
    assert.ok(variant);
    await reserve(store.id, "cs_pay", [item(variant.id, 1)]);

    assert.equal(
      await markOrderPaid(db, "acct_rayo", payment("cs_pay")),
      false,
    );
    assert.equal(
      await markOrderPaid(db, "acct_kickflip", payment("cs_pay")),
      true,
    );
    assert.equal(
      await markOrderPaid(db, "acct_kickflip", payment("cs_pay")),
      false,
    );

    const order = await getOrderBySession(db, store.id, "cs_pay");
    assert.equal(order?.status, "paid");
    assert.equal(order?.email, "buyer@example.com");
  });
});

describe("cancelOrder", () => {
  test("puts the stock back once", async () => {
    const store = await storeBySlug("kickflip");
    const variant = (await storeVariants(store.id)).at(-1);
    assert.ok(variant);
    const before = await inventoryOf(variant.id);
    assert.ok(before !== undefined);
    await reserve(store.id, "cs_expire", [item(variant.id, 3)]);

    assert.equal(await cancelOrder(db, "acct_rayo", "cs_expire"), false);
    assert.equal(await cancelOrder(db, "acct_kickflip", "cs_expire"), true);
    assert.equal(await cancelOrder(db, "acct_kickflip", "cs_expire"), false);
    assert.equal(await inventoryOf(variant.id), before);
  });

  test("leaves a paid order and its stock alone", async () => {
    const store = await storeBySlug("kickflip");
    const variant = (await storeVariants(store.id)).at(-1);
    assert.ok(variant);
    await reserve(store.id, "cs_paid_then_expired", [item(variant.id, 1)]);
    await markOrderPaid(db, "acct_kickflip", payment("cs_paid_then_expired"));
    const held = await inventoryOf(variant.id);

    assert.equal(
      await cancelOrder(db, "acct_kickflip", "cs_paid_then_expired"),
      false,
    );
    assert.equal(await inventoryOf(variant.id), held);
    const [order] = await db
      .select({ status: orders.status })
      .from(orders)
      .where(eq(orders.stripeCheckoutSessionId, "cs_paid_then_expired"));
    assert.equal(order?.status, "paid");
  });
});

describe("an order after the store's account is replaced", () => {
  test("still settles on the account its session was created on", async () => {
    const store = await storeBySlug("kickflip");
    const variant = (await storeVariants(store.id)).at(-1);
    assert.ok(variant);
    const before = await inventoryOf(variant.id);
    await reserve(store.id, "cs_old_account", [item(variant.id, 1)]);
    await db
      .update(stores)
      .set({ stripeAccountId: "acct_kickflip_new" })
      .where(eq(stores.id, store.id));

    assert.equal(
      await cancelOrder(db, "acct_kickflip_new", "cs_old_account"),
      false,
    );
    assert.equal(
      await cancelOrder(db, "acct_kickflip", "cs_old_account"),
      true,
    );
    assert.equal(await inventoryOf(variant.id), before);
  });
});

describe("listPendingCheckouts", () => {
  test("lists only one store's pending sessions", async () => {
    const kickflip = await storeBySlug("kickflip");
    const rayo = await storeBySlug("rayo");
    const kickflipVariant = (await storeVariants(kickflip.id)).at(-1);
    const rayoVariant = (await storeVariants(rayo.id)).at(-1);
    assert.ok(kickflipVariant && rayoVariant);
    await reserve(kickflip.id, "cs_open", [item(kickflipVariant.id, 1)]);
    await reserve(kickflip.id, "cs_open_paid", [item(kickflipVariant.id, 1)]);
    await markOrderPaid(db, "acct_kickflip", payment("cs_open_paid"));
    await reserve(rayo.id, "cs_open_rayo", [item(rayoVariant.id, 1)]);

    const sessions = (await listPendingCheckouts(db, kickflip.id)).map(
      (checkout) => checkout.sessionId,
    );
    assert.ok(sessions.includes("cs_open"));
    assert.ok(!sessions.includes("cs_open_paid"));
    assert.ok(!sessions.includes("cs_open_rayo"));
    assert.deepEqual(
      (await listPendingCheckouts(db, kickflip.id)).find(
        (checkout) => checkout.sessionId === "cs_open",
      ),
      { stripeAccountId: "acct_kickflip", sessionId: "cs_open" },
    );
  });
});

describe("archived store checkout", () => {
  test("blocks new checkout lookups once a store is archived", async (t) => {
    const store = await storeBySlug("rayo");
    await db
      .update(stores)
      .set({ archivedAt: new Date() })
      .where(eq(stores.id, store.id));
    t.after(async () => {
      await db
        .update(stores)
        .set({ archivedAt: null })
        .where(eq(stores.id, store.id));
    });

    assert.equal(await getCheckoutStore(db, store.id), undefined);
  });

  test("refuses to reserve stock once a store is archived", async (t) => {
    const store = await storeBySlug("rayo");
    const variant = (await storeVariants(store.id)).at(-1);
    assert.ok(variant);
    const before = await inventoryOf(variant.id);
    await db
      .update(stores)
      .set({ archivedAt: new Date() })
      .where(eq(stores.id, store.id));
    t.after(async () => {
      await db
        .update(stores)
        .set({ archivedAt: null })
        .where(eq(stores.id, store.id));
    });

    assert.equal(
      await reserve(store.id, "cs_after_archive", [item(variant.id, 1)]),
      false,
    );
    assert.equal(await inventoryOf(variant.id), before);
    assert.ok(
      !(await listPendingCheckouts(db, store.id)).some(
        (checkout) => checkout.sessionId === "cs_after_archive",
      ),
    );
  });

  test("falls back to any saved translation when the default locale has none", async () => {
    const store = await storeBySlug("kickflip");
    const [variant] = await storeVariants(store.id);
    assert.ok(variant);

    const loaded = await getCheckoutVariant(
      db,
      { id: store.id, defaultLocale: "de" },
      "de",
      variant.id,
    );
    assert.ok(loaded);
    assert.equal(loaded.id, variant.id);
  });
});
