import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";

import {
  cancelOrder,
  getOrderBySession,
  listCheckoutVariants,
  listPendingHold,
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

describe("listCheckoutVariants", () => {
  test("names each variant in the requested locale, falling back to the default", async () => {
    const store = await storeBySlug("kickflip");
    const [first, second] = await storeVariants(store.id);
    assert.ok(first && second);
    const ids = [second.id, first.id];

    const english = await listCheckoutVariants(db, store, "en", ids);
    const spanish = await listCheckoutVariants(db, store, "es", ids);
    const french = await listCheckoutVariants(db, store, "fr", ids);
    assert.deepEqual(
      english.map((variant) => variant.id),
      ids,
    );
    assert.equal(spanish.length, 2);
    assert.notEqual(spanish[0]?.productName, english[0]?.productName);
    assert.notEqual(spanish[0]?.productSlug, english[0]?.productSlug);
    assert.equal(french[0]?.productName, english[0]?.productName);
  });

  test("leaves out another store's variant and a draft product's", async () => {
    const kickflip = await storeBySlug("kickflip");
    const rayo = await storeBySlug("rayo");
    const [kickflipVariant] = await storeVariants(kickflip.id);
    const [rayoVariant] = await storeVariants(rayo.id);
    assert.ok(kickflipVariant && rayoVariant);

    const mixed = await listCheckoutVariants(db, kickflip, "en", [
      rayoVariant.id,
      kickflipVariant.id,
    ]);
    assert.deepEqual(
      mixed.map((variant) => variant.id),
      [kickflipVariant.id],
    );

    await db
      .update(products)
      .set({ status: "draft" })
      .where(eq(products.id, rayoVariant.productId));
    assert.deepEqual(
      await listCheckoutVariants(db, rayo, "en", [rayoVariant.id]),
      [],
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

  test("holds several variants in one order", async () => {
    const store = await storeBySlug("kickflip");
    const [, first, second] = (await storeVariants(store.id)).filter(
      (variant) => variant.inventory >= 2,
    );
    assert.ok(first && second);

    assert.equal(
      await reserve(store.id, "cs_cart", [
        item(second.id, 2),
        item(first.id, 1),
      ]),
      true,
    );
    assert.equal(await inventoryOf(first.id), first.inventory - 1);
    assert.equal(await inventoryOf(second.id), second.inventory - 2);
    const order = await getOrderBySession(db, store.id, "cs_cart");
    assert.equal(order?.items.length, 2);
    assert.equal(order?.total, 18000);

    assert.equal(await cancelOrder(db, "acct_kickflip", "cs_cart"), true);
    assert.equal(await cancelOrder(db, "acct_kickflip", "cs_cart"), false);
    assert.equal(await inventoryOf(first.id), first.inventory);
    assert.equal(await inventoryOf(second.id), second.inventory);
  });

  test("lets only one of two checkouts take the last unit", async () => {
    const store = await storeBySlug("kickflip");
    const variant = (await storeVariants(store.id)).find(
      (candidate) => candidate.inventory > 0,
    );
    assert.ok(variant);
    const stock = variant.inventory;

    const results = await Promise.all([
      reserve(store.id, "cs_race_a", [item(variant.id, stock)]),
      reserve(store.id, "cs_race_b", [item(variant.id, stock)]),
    ]);
    assert.equal(results.filter(Boolean).length, 1);
    assert.equal(await inventoryOf(variant.id), 0);

    const winner = results[0] ? "cs_race_a" : "cs_race_b";
    await cancelOrder(db, "acct_kickflip", winner);
    assert.equal(await inventoryOf(variant.id), stock);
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

describe("listPendingHold", () => {
  test("lists only a pending order's stock, in its own store", async () => {
    const kickflip = await storeBySlug("kickflip");
    const rayo = await storeBySlug("rayo");
    const variant = (await storeVariants(kickflip.id)).at(-1);
    assert.ok(variant);
    await reserve(kickflip.id, "cs_held", [item(variant.id, 2)]);
    const order = await getOrderBySession(db, kickflip.id, "cs_held");
    assert.ok(order);
    const checkout = { orderId: order.id, sessionId: "cs_held" };

    assert.deepEqual(await listPendingHold(db, kickflip.id, checkout), [
      { variantId: variant.id, quantity: 2 },
    ]);
    assert.deepEqual(await listPendingHold(db, rayo.id, checkout), []);
    assert.deepEqual(
      await listPendingHold(db, kickflip.id, {
        orderId: randomUUID(),
        sessionId: "cs_held",
      }),
      [],
    );

    await markOrderPaid(db, "acct_kickflip", payment("cs_held"));
    assert.deepEqual(await listPendingHold(db, kickflip.id, checkout), []);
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
