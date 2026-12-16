import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, test } from "node:test";

import {
  markOrderPaid,
  type OrderTaxCalculation,
  reserveOrder,
  syncOrderTaxRecord,
} from "./checkout.ts";
import { activateGiftCard, addGiftCard } from "./gift-cards.ts";
import { giftCards, orders, stores, variants } from "./schema/index.ts";
import { getStoreBySlug } from "./storefront.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

let kickflip: string;
let variantId: string;

before(async () => {
  const store = await getStoreBySlug(db, "kickflip");
  assert.ok(store);
  kickflip = store.id;
  await db
    .update(stores)
    .set({ stripeAccountId: "acct_kickflip" })
    .where(eq(stores.id, kickflip));
  const [variant] = await db
    .select({ id: variants.id })
    .from(variants)
    .where(eq(variants.storeId, kickflip))
    .limit(1);
  assert.ok(variant);
  variantId = variant.id;
  await db.update(variants).set({ inventory: 1000 });
});

beforeEach(async () => {
  await db.delete(giftCards);
  await db.delete(orders);
});

async function issueCard(amount: number) {
  const card = await addGiftCard(db, {
    storeId: kickflip,
    currency: "usd",
    amount,
    locale: "en",
  });
  assert.ok(await activateGiftCard(db, { id: card.id, storeId: kickflip }));
  return card.id;
}

const address = {
  name: "Alex Rivera",
  line1: "185 Berry St",
  city: "San Francisco",
  state: "CA",
  postalCode: "94107",
  country: "US",
};

const tax: OrderTaxCalculation = {
  calculationId: "taxcalc_1",
  amount: 222,
  itemsAmount: 172,
  isAdded: true,
};

let sessionSequence = 0;

async function checkout(giftCard: { id: string; amount: number }) {
  sessionSequence += 1;
  const sessionId = `cs_tax_${sessionSequence}`;
  const orderId = randomUUID();
  const isReserved = await reserveOrder(db, {
    id: orderId,
    storeId: kickflip,
    stripeAccountId: "acct_kickflip",
    stripeCheckoutSessionId: sessionId,
    locale: "en",
    currency: "usd",
    items: [
      {
        variantId,
        productName: "Grip Tape",
        variantName: "Black",
        unitPrice: 999,
        quantity: 2,
      },
    ],
    giftCard,
    shippingAddress: address,
    tax,
  });
  return { isReserved, sessionId, orderId };
}

async function orderOf(orderId: string) {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  assert.ok(order);
  return order;
}

describe("taxing an order before its gift card", () => {
  test("lets the card pay the items' tax but not the shipping's", async () => {
    const card = await issueCard(5000);
    assert.equal(
      (await checkout({ id: card, amount: 1998 + 173 })).isReserved,
      false,
    );
    const { isReserved, orderId } = await checkout({
      id: card,
      amount: 1998 + 172,
    });
    assert.ok(isReserved);

    const order = await orderOf(orderId);
    assert.equal(order.taxTotal, 222);
    assert.equal(order.total, 1998 + 222 - 2170);
    assert.equal(order.stripeTaxCalculationId, "taxcalc_1");
    assert.deepEqual(order.shippingAddress, address);
  });

  test("keeps the tax and address worked out before checkout once paid", async () => {
    const card = await issueCard(1501);
    const { sessionId, orderId } = await checkout({ id: card, amount: 1501 });
    assert.ok(
      await markOrderPaid(db, "acct_kickflip", {
        sessionId,
        email: "buyer@example.com",
        total: 1998 + 222 + 500 - 1501,
        stripePaymentIntentId: `pi_${sessionId}`,
        shippingAddress: null,
        shippingTotal: 500,
        shippingRateName: "Standard",
        discount: { code: null, discountCodeId: null, amount: 1501 },
        taxTotal: 0,
      }),
    );

    const order = await orderOf(orderId);
    assert.equal(order.taxTotal, 222);
    assert.equal(order.giftCardTotal, 1501);
    assert.equal(order.discountTotal, 0);
    assert.deepEqual(order.shippingAddress, address);
  });

  test("saves what a tax sync returns while the order is locked, and only for its own store", async () => {
    const card = await issueCard(1501);
    const { sessionId, orderId } = await checkout({ id: card, amount: 1501 });

    let seen: string[] = [];
    await syncOrderTaxRecord(
      db,
      { stripeAccountId: "acct_other" },
      { orderId },
      async (order) => {
        seen.push(order.id);
        return null;
      },
    );
    assert.deepEqual(seen, []);

    await syncOrderTaxRecord(
      db,
      { stripeAccountId: "acct_kickflip" },
      { sessionId },
      async (order) => {
        seen.push(order.calculationId ?? "");
        return { transactionId: "tax_1", reversedAmount: 0 };
      },
    );
    assert.deepEqual(seen, ["taxcalc_1"]);

    seen = [];
    const first = syncOrderTaxRecord(
      db,
      { storeId: kickflip },
      { orderId },
      async (order) => {
        seen.push(`start ${order.reversedAmount}`);
        await new Promise((resolve) => setTimeout(resolve, 50));
        seen.push("end");
        return { transactionId: "tax_1", reversedAmount: 300 };
      },
    );
    const second = syncOrderTaxRecord(
      db,
      { storeId: kickflip },
      { orderId },
      async (order) => {
        seen.push(`start ${order.reversedAmount}`);
        return null;
      },
    );
    await Promise.all([first, second]);
    assert.deepEqual(seen, ["start 0", "end", "start 300"]);

    const order = await orderOf(orderId);
    assert.equal(order.stripeTaxTransactionId, "tax_1");
    assert.equal(order.taxReversedAmount, 300);
  });
});
