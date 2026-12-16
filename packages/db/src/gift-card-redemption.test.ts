import { eq, sum } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, test } from "node:test";

import {
  cancelOrder,
  cancelUnchargedOrder,
  getCheckoutStore,
  getOrderBySession,
  markOrderPaid,
  reserveOrder,
  syncOrderRefund,
} from "./checkout.ts";
import {
  activateGiftCard,
  addGiftCard,
  getCartGiftCard,
  getGiftCard,
  setGiftCardDisabled,
} from "./gift-cards.ts";
import { getOrderByStatusToken } from "./order-status.ts";
import { listOrderRefunds } from "./refunds.ts";
import {
  giftCards,
  giftCardTransactions,
  orders,
  stores,
  variants,
} from "./schema/index.ts";
import { getStoreBySlug } from "./storefront.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

let kickflip: string;
let rayo: string;
let variantId: string;

before(async () => {
  const kickflipStore = await getStoreBySlug(db, "kickflip");
  const rayoStore = await getStoreBySlug(db, "rayo");
  assert.ok(kickflipStore && rayoStore);
  kickflip = kickflipStore.id;
  rayo = rayoStore.id;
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

async function issueCard(amount: number, storeId = kickflip) {
  const card = await addGiftCard(db, {
    storeId,
    currency: "usd",
    amount,
    locale: "en",
  });
  assert.ok(await activateGiftCard(db, { id: card.id, storeId }));
  return card.id;
}

async function balanceOf(giftCardId: string) {
  const [card] = await db
    .select({ balance: giftCards.balance })
    .from(giftCards)
    .where(eq(giftCards.id, giftCardId));
  return card?.balance;
}

async function ledgerOf(giftCardId: string) {
  const [row] = await db
    .select({ total: sum(giftCardTransactions.amount).mapWith(Number) })
    .from(giftCardTransactions)
    .where(eq(giftCardTransactions.giftCardId, giftCardId));
  return row?.total ?? 0;
}

async function historyOf(giftCardId: string) {
  const card = await getGiftCard(db, kickflip, giftCardId);
  return card?.history.map((entry) => [entry.kind, entry.amount]) ?? [];
}

let sessionSequence = 0;

async function checkout(
  subtotal: number,
  giftCard: { id: string; amount: number } | null,
  storeId = kickflip,
) {
  sessionSequence += 1;
  const sessionId = `cs_redeem_${sessionSequence}`;
  const orderId = randomUUID();
  const isReserved = await reserveOrder(db, {
    id: orderId,
    storeId,
    stripeAccountId: "acct_kickflip",
    stripeCheckoutSessionId: sessionId,
    locale: "en",
    currency: "usd",
    items: [
      {
        variantId,
        productName: "Classic Deck",
        variantName: "8.0",
        unitPrice: subtotal,
        quantity: 1,
      },
    ],
    giftCard,
  });
  return { isReserved, sessionId, orderId };
}

function pay(sessionId: string, total: number, discount: number) {
  return markOrderPaid(db, "acct_kickflip", {
    sessionId,
    email: "buyer@example.com",
    total,
    stripePaymentIntentId: `pi_${sessionId}`,
    shippingAddress: null,
    shippingTotal: 0,
    shippingRateName: null,
    discount:
      discount > 0
        ? { code: null, discountCodeId: null, amount: discount }
        : null,
    taxTotal: 0,
  });
}

function refund(sessionId: string, charged: number, amountRefunded: number) {
  return syncOrderRefund(db, "acct_kickflip", {
    paymentIntentId: `pi_${sessionId}`,
    amount: charged,
    amountRefunded,
    isFullyRefunded: amountRefunded >= charged,
    refunds: [
      {
        id: `re_${sessionId}_${amountRefunded}`,
        amount: amountRefunded,
        status: "succeeded",
        orderRefundId: null,
      },
    ],
  });
}

describe("redeeming a gift card", () => {
  test("cancels an order the card paid in full and puts the card's part back once", async () => {
    const card = await issueCard(5000);
    const { orderId, sessionId } = await checkout(3000, {
      id: card,
      amount: 3000,
    });
    const [before] = await db
      .select({ inventory: variants.inventory })
      .from(variants)
      .where(eq(variants.id, variantId));
    assert.ok(await pay(sessionId, 0, 3000));
    await db
      .update(orders)
      .set({ stripePaymentIntentId: null })
      .where(eq(orders.id, orderId));

    const request = {
      id: randomUUID(),
      reason: "Out of stock",
      createdBy: null,
    };
    assert.equal(
      await cancelUnchargedOrder(db, rayo, orderId, request),
      "missing",
    );
    assert.equal(
      await cancelUnchargedOrder(db, kickflip, orderId, request),
      "canceled",
    );
    assert.equal(
      await cancelUnchargedOrder(db, kickflip, orderId, request),
      "canceled",
    );
    assert.equal(
      await cancelUnchargedOrder(db, kickflip, orderId, {
        ...request,
        id: randomUUID(),
      }),
      "not-refundable",
    );
    const refunds = await listOrderRefunds(db, kickflip, orderId);
    assert.deepEqual(
      refunds.map((refund) => [refund.amount, refund.cancel, refund.reason]),
      [[0, true, "Out of stock"]],
    );
    assert.equal(await balanceOf(card), 5000);
    assert.equal(await ledgerOf(card), 5000);
    const [after] = await db
      .select({ inventory: variants.inventory })
      .from(variants)
      .where(eq(variants.id, variantId));
    assert.equal(after?.inventory, (before?.inventory ?? 0) + 1);
    const order = await getOrderBySession(db, kickflip, sessionId);
    assert.equal(order?.status, "canceled");
    const [token] = await db
      .select({ statusToken: orders.statusToken })
      .from(orders)
      .where(eq(orders.id, orderId));
    const status = await getOrderByStatusToken(
      db,
      kickflip,
      token?.statusToken ?? "",
    );
    assert.deepEqual(
      status?.history.map((entry) => entry.kind),
      ["placed", "paid", "canceled"],
    );
  });

  test("leaves an order with a charge to the Stripe refund", async () => {
    const card = await issueCard(5000);
    const { orderId, sessionId } = await checkout(8000, {
      id: card,
      amount: 5000,
    });
    assert.ok(await pay(sessionId, 3000, 5000));
    assert.equal(
      await cancelUnchargedOrder(db, kickflip, orderId, {
        id: randomUUID(),
        reason: null,
        createdBy: null,
      }),
      "charged",
    );
    assert.equal(await balanceOf(card), 0);
  });

  test("counts the buyer's own unfinished checkout as still on the card", async () => {
    const card = await issueCard(5000);
    const { orderId, sessionId } = await checkout(3000, {
      id: card,
      amount: 3000,
    });

    assert.equal((await getCartGiftCard(db, kickflip, card))?.balance, 2000);
    assert.equal(
      (await getCartGiftCard(db, kickflip, card, orderId))?.balance,
      5000,
    );
    assert.ok(await pay(sessionId, 0, 3000));
    assert.equal(
      (await getCartGiftCard(db, kickflip, card, orderId))?.balance,
      2000,
    );
  });

  test("spends part of a card on one order and the rest on the next", async () => {
    const card = await issueCard(5000);

    const first = await checkout(3000, { id: card, amount: 3000 });
    assert.ok(first.isReserved);
    assert.equal(await balanceOf(card), 2000);
    assert.ok(await pay(first.sessionId, 0, 3000));

    const second = await checkout(4500, { id: card, amount: 2000 });
    assert.ok(second.isReserved);
    assert.ok(await pay(second.sessionId, 2500, 2000));

    assert.equal(await balanceOf(card), 0);
    assert.equal(await ledgerOf(card), 0);
    assert.deepEqual(await historyOf(card), [
      ["issued", 5000],
      ["redeemed", -3000],
      ["redeemed", -2000],
    ]);
    const order = await getOrderBySession(db, kickflip, second.sessionId);
    assert.equal(order?.total, 2500);
    assert.equal(order?.giftCardTotal, 2000);
    assert.equal(order?.discountTotal, 0);
    assert.equal(order?.giftCardLast4?.length, 4);
  });

  test("refuses more than the balance or the order's items, and holds nothing", async () => {
    const card = await issueCard(5000);
    const [before] = await db
      .select({ inventory: variants.inventory })
      .from(variants)
      .where(eq(variants.id, variantId));

    assert.equal(
      (await checkout(8000, { id: card, amount: 6000 })).isReserved,
      false,
    );
    assert.equal(
      (await checkout(2000, { id: card, amount: 3000 })).isReserved,
      false,
    );
    assert.equal(await balanceOf(card), 5000);
    assert.deepEqual(await historyOf(card), [["issued", 5000]]);
    const [after] = await db
      .select({ inventory: variants.inventory })
      .from(variants)
      .where(eq(variants.id, variantId));
    assert.equal(after?.inventory, before?.inventory);
    assert.deepEqual(await db.select().from(orders), []);
  });

  test("lets only one of two checkouts at once spend the same balance", async () => {
    const card = await issueCard(5000);
    const results = await Promise.all([
      checkout(5000, { id: card, amount: 5000 }),
      checkout(5000, { id: card, amount: 5000 }),
      checkout(4000, { id: card, amount: 4000 }),
    ]);
    assert.equal(results.filter((result) => result.isReserved).length, 1);
    const balance = await balanceOf(card);
    assert.ok(balance !== undefined && balance >= 0);
    assert.equal(await ledgerOf(card), balance);
  });

  test("won't spend a disabled card or another store's card", async () => {
    const card = await issueCard(5000);
    assert.ok(await setGiftCardDisabled(db, kickflip, card, true));
    assert.equal(
      (await checkout(3000, { id: card, amount: 3000 })).isReserved,
      false,
    );

    const rayoCard = await issueCard(5000, rayo);
    assert.equal(
      (await checkout(3000, { id: rayoCard, amount: 3000 })).isReserved,
      false,
    );
    assert.equal(await balanceOf(rayoCard), 5000);
  });

  test("gives the balance back once when the checkout isn't paid", async () => {
    const card = await issueCard(5000);
    const { sessionId } = await checkout(3000, { id: card, amount: 3000 });
    assert.ok(await cancelOrder(db, "acct_kickflip", sessionId));
    assert.equal(await cancelOrder(db, "acct_kickflip", sessionId), false);
    assert.equal(await balanceOf(card), 5000);
    assert.deepEqual(await historyOf(card), [
      ["issued", 5000],
      ["redeemed", -3000],
      ["released", 3000],
    ]);
  });

  test("gives back what Stripe didn't take off at payment", async () => {
    const card = await issueCard(5000);
    const { sessionId } = await checkout(3000, { id: card, amount: 3000 });
    assert.ok(await pay(sessionId, 1000, 2000));
    assert.equal(await balanceOf(card), 3000);
    assert.equal(await ledgerOf(card), 3000);
    const order = await getOrderBySession(db, kickflip, sessionId);
    assert.equal(order?.giftCardTotal, 2000);
    assert.equal(order?.discountTotal, 0);
  });

  test("puts the card's part back once when the order is refunded in full, not for a partial refund", async () => {
    const card = await issueCard(5000);
    const { sessionId } = await checkout(8000, { id: card, amount: 5000 });
    assert.ok(await pay(sessionId, 3000, 5000));
    assert.equal(await balanceOf(card), 0);

    assert.equal(await refund(sessionId, 3000, 1000), "partial");
    assert.equal(await balanceOf(card), 0);

    assert.equal(await refund(sessionId, 3000, 3000), "refunded");
    assert.equal(await refund(sessionId, 3000, 3000), "refunded");
    assert.equal(await balanceOf(card), 5000);
    assert.deepEqual(await historyOf(card), [
      ["issued", 5000],
      ["redeemed", -5000],
      ["restored", 5000],
    ]);
  });

  test("offers the code field once a store has a card with money on it", async () => {
    await db
      .update(stores)
      .set({ hasGiftCards: false })
      .where(eq(stores.id, kickflip));
    assert.equal(
      (await getCheckoutStore(db, kickflip))?.hasGiftCardCodes,
      false,
    );
    const card = await issueCard(1000);
    assert.equal(
      (await getCheckoutStore(db, kickflip))?.hasGiftCardCodes,
      true,
    );
    await setGiftCardDisabled(db, kickflip, card, true);
    assert.equal(
      (await getCheckoutStore(db, kickflip))?.hasGiftCardCodes,
      false,
    );
  });
});
