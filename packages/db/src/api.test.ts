import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";

import {
  getApiOrder,
  getApiProduct,
  listApiOrders,
  listApiProducts,
} from "./api.ts";
import { markOrderPaid, reserveOrder } from "./checkout.ts";
import * as schema from "./schema/index.ts";
import { createTestDb } from "./testing.ts";

const { stores, variants } = schema;

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

let storeId: string;
let otherStoreId: string;
let variantId: string;

before(async () => {
  const [rayo] = await db
    .select({ id: stores.id })
    .from(stores)
    .where(eq(stores.slug, "rayo"));
  const [other] = await db
    .select({ id: stores.id })
    .from(stores)
    .where(eq(stores.slug, "kickflip"));
  assert.ok(rayo && other);
  storeId = rayo.id;
  otherStoreId = other.id;
  await db
    .update(stores)
    .set({ stripeAccountId: "acct_rayo" })
    .where(eq(stores.id, storeId));
  const [variant] = await db
    .select({ id: variants.id })
    .from(variants)
    .where(eq(variants.storeId, storeId))
    .limit(1);
  assert.ok(variant);
  variantId = variant.id;
});

async function placeOrder({ isPaid }: { isPaid: boolean }) {
  const orderId = randomUUID();
  const sessionId = `cs_${orderId}`;
  assert.ok(
    await reserveOrder(db, {
      id: orderId,
      storeId,
      stripeAccountId: "acct_rayo",
      stripeCheckoutSessionId: sessionId,
      locale: "en",
      currency: "usd",
      items: [
        {
          variantId,
          productName: "Deck",
          variantName: "8.25",
          unitPrice: 5000,
          quantity: 1,
        },
      ],
    }),
  );
  if (isPaid) {
    assert.ok(
      await markOrderPaid(db, "acct_rayo", {
        sessionId,
        email: "buyer@example.com",
        total: 5000,
        stripePaymentIntentId: `pi_${orderId}`,
        shippingAddress: {
          name: "Ana",
          line1: "1 Main St",
          city: "Austin",
          postalCode: "78701",
          country: "US",
        },
        shippingTotal: 0,
        shippingRateName: null,
        discount: null,
        taxTotal: 0,
      }),
    );
  }
  return orderId;
}

describe("listApiProducts", () => {
  test("pages through a store's products newest first", async () => {
    const first = await listApiProducts(db, storeId, { limit: 1 });
    assert.ok(first);
    assert.equal(first.data.length, 1);
    assert.equal(first.hasMore, true);
    const [product] = first.data;
    assert.ok(product?.name);
    assert.ok(product.variants.length > 0);
    assert.equal(typeof product.variants[0]?.price, "number");

    const last = first.data.at(-1);
    assert.ok(last);
    const next = await listApiProducts(db, storeId, {
      limit: 100,
      startingAfter: last.id,
    });
    assert.ok(next);
    const seen = new Set(first.data.map((row) => row.id));
    assert.ok(next.data.length > 0);
    assert.ok(next.data.every((row) => !seen.has(row.id)));
  });

  test("never reads another store's products", async () => {
    const theirs = await listApiProducts(db, otherStoreId, { limit: 1 });
    const [product] = theirs?.data ?? [];
    assert.ok(product);
    assert.equal(await getApiProduct(db, storeId, product.id), null);
    assert.equal(
      await listApiProducts(db, storeId, {
        limit: 10,
        startingAfter: product.id,
      }),
      null,
    );
  });
});

describe("listApiOrders", () => {
  test("lists paid orders with their items and leaves out checkouts in progress", async () => {
    const paidId = await placeOrder({ isPaid: true });
    const pendingId = await placeOrder({ isPaid: false });

    const page = await listApiOrders(db, storeId, { limit: 100 });
    assert.ok(page);
    const ids = page.data.map((order) => order.id);
    assert.ok(ids.includes(paidId));
    assert.ok(!ids.includes(pendingId));
    assert.equal(await getApiOrder(db, storeId, pendingId), null);

    const order = await getApiOrder(db, storeId, paidId);
    assert.ok(order);
    assert.equal(order.status, "paid");
    assert.equal(order.total, 5000);
    assert.equal(order.shipping_address?.postal_code, "78701");
    assert.equal(order.items[0]?.variant_id, variantId);

    assert.equal(await getApiOrder(db, otherStoreId, paidId), null);
    const shipped = await listApiOrders(db, storeId, {
      limit: 100,
      status: "fulfilled",
    });
    assert.ok(shipped && !shipped.data.some((row) => row.id === paidId));
  });
});
