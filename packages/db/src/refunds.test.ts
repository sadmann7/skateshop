import { and, asc, desc, eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";

import {
  getOrderBySession,
  markOrderPaid,
  markOrderShipped,
  reserveOrder,
  syncOrderRefund,
} from "./checkout.ts";
import {
  createOrderRefund,
  listOrderRefunds,
  listUnsentOrderRefunds,
  markOrderRefundFailed,
  type OrderRefundRequest,
  setOrderRefundStripeId,
  type StripeRefund,
} from "./refunds.ts";
import {
  orderEmails,
  orderItems,
  orderRefunds,
  orders,
  stores,
  variants,
} from "./schema/index.ts";
import { getStoreBySlug } from "./storefront.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();
const account = "acct_kickflip";

after(async () => {
  await client.close();
});

before(async () => {
  await db
    .update(stores)
    .set({ stripeAccountId: account })
    .where(eq(stores.slug, "kickflip"));
});

async function inventoryOf(variantId: string) {
  const [row] = await db
    .select({ inventory: variants.inventory })
    .from(variants)
    .where(eq(variants.id, variantId));
  assert.ok(row);
  return row.inventory;
}

async function paidOrder(
  sessionId: string,
  discountTotal = 0,
  tax: { total: number; isAdded: boolean } = { total: 0, isAdded: false },
) {
  const store = await getStoreBySlug(db, "kickflip");
  assert.ok(store);
  const [first, second] = await db
    .select({ id: variants.id })
    .from(variants)
    .where(eq(variants.storeId, store.id))
    .orderBy(desc(variants.inventory), asc(variants.id));
  assert.ok(first && second);
  await reserveOrder(db, {
    id: randomUUID(),
    storeId: store.id,
    stripeAccountId: account,
    stripeCheckoutSessionId: sessionId,
    locale: "en",
    currency: "usd",
    items: [
      {
        variantId: first.id,
        productName: "Deck",
        variantName: "8.0",
        unitPrice: 6000,
        quantity: 2,
      },
      {
        variantId: second.id,
        productName: "Wheels",
        variantName: "52mm",
        unitPrice: 3000,
        quantity: 1,
      },
    ],
  });
  await markOrderPaid(db, account, {
    sessionId,
    email: "buyer@example.com",
    total: 15000 - discountTotal + (tax.isAdded ? tax.total : 0),
    stripePaymentIntentId: `pi_${sessionId}`,
    shippingAddress: null,
    shippingTotal: 0,
    shippingRateName: null,
    discount: discountTotal
      ? { code: "SPRING", discountCodeId: null, amount: discountTotal }
      : null,
    taxTotal: tax.total,
  });
  const order = await getOrderBySession(db, store.id, sessionId);
  assert.ok(order);
  const items = await db
    .select({ id: orderItems.id, variantId: orderItems.variantId })
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id))
    .orderBy(asc(orderItems.unitPrice));
  const [wheels, deck] = items;
  assert.ok(wheels?.variantId && deck?.variantId);
  return {
    storeId: store.id,
    orderId: order.id,
    paymentIntentId: `pi_${sessionId}`,
    deck: { id: deck.id, variantId: deck.variantId },
    wheels: { id: wheels.id, variantId: wheels.variantId },
  };
}

function request(overrides: Partial<OrderRefundRequest>): OrderRefundRequest {
  return {
    id: randomUUID(),
    mode: "items",
    items: [],
    reason: null,
    restock: false,
    cancel: false,
    createdBy: null,
    ...overrides,
  };
}

function sync(paymentIntentId: string, refunds: StripeRefund[]) {
  const amountRefunded = refunds
    .filter((refund) => refund.status !== "failed")
    .reduce((sum, refund) => sum + refund.amount, 0);
  return syncOrderRefund(db, account, {
    paymentIntentId,
    amount: 15000,
    amountRefunded,
    isFullyRefunded: amountRefunded >= 15000,
    refunds,
  });
}

async function itemsOf(orderId: string) {
  return db
    .select({
      id: orderItems.id,
      refundedQuantity: orderItems.refundedQuantity,
      restockedQuantity: orderItems.restockedQuantity,
    })
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId))
    .orderBy(asc(orderItems.unitPrice));
}

async function orderOf(orderId: string) {
  const [row] = await db
    .select({
      status: orders.status,
      refundedAmount: orders.refundedAmount,
      canceledAt: orders.canceledAt,
    })
    .from(orders)
    .where(eq(orders.id, orderId));
  assert.ok(row);
  return row;
}

async function refundEmails(orderId: string) {
  return db
    .select({ amount: orderEmails.amount })
    .from(orderEmails)
    .where(
      and(
        eq(orderEmails.orderId, orderId),
        eq(orderEmails.kind, "order_refunded"),
      ),
    );
}

describe("createOrderRefund", () => {
  test("refunds once when the same request is submitted twice", async () => {
    const order = await paidOrder("cs_refund_double");
    const deckStock = await inventoryOf(order.deck.variantId);
    const ask = request({
      items: [{ orderItemId: order.deck.id, quantity: 1 }],
      restock: true,
    });

    const first = await createOrderRefund(
      db,
      order.storeId,
      order.orderId,
      ask,
    );
    const second = await createOrderRefund(
      db,
      order.storeId,
      order.orderId,
      ask,
    );
    assert.equal(first.status, "created");
    assert.equal(second.status, "existing");
    assert.ok(first.status === "created" && second.status === "existing");
    assert.equal(second.refund.id, first.refund.id);
    assert.equal(first.refund.amount, 6000);

    const stripeRefund = {
      id: "re_double",
      amount: 6000,
      status: "succeeded",
      orderRefundId: ask.id,
    };
    assert.equal(await sync(order.paymentIntentId, [stripeRefund]), "partial");
    assert.equal(await sync(order.paymentIntentId, [stripeRefund]), "partial");

    const rows = await db
      .select()
      .from(orderRefunds)
      .where(eq(orderRefunds.orderId, order.orderId));
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.stripeRefundId, "re_double");
    assert.equal(rows[0]?.status, "succeeded");
    const [, deck] = await itemsOf(order.orderId);
    assert.equal(deck?.refundedQuantity, 1);
    assert.equal(deck?.restockedQuantity, 1);
    assert.equal(await inventoryOf(order.deck.variantId), deckStock + 1);
    assert.equal((await orderOf(order.orderId)).refundedAmount, 6000);
    assert.deepEqual(await refundEmails(order.orderId), [{ amount: 6000 }]);
  });

  test("won't refund more of an item than is left, counting refunds in flight", async () => {
    const order = await paidOrder("cs_refund_too_many");
    const first = await createOrderRefund(
      db,
      order.storeId,
      order.orderId,
      request({ items: [{ orderItemId: order.deck.id, quantity: 2 }] }),
    );
    assert.equal(first.status, "created");

    const more = request({
      items: [{ orderItemId: order.deck.id, quantity: 1 }],
    });
    assert.equal(
      (await createOrderRefund(db, order.storeId, order.orderId, more)).status,
      "too-many",
    );

    assert.ok(first.status === "created");
    await markOrderRefundFailed(db, order.storeId, first.refund.id);
    assert.equal(
      (await createOrderRefund(db, order.storeId, order.orderId, more)).status,
      "created",
    );
  });

  test("takes an item's share of the discount off its refund", async () => {
    const order = await paidOrder("cs_refund_discounted", 3000);
    const refund = await createOrderRefund(
      db,
      order.storeId,
      order.orderId,
      request({ items: [{ orderItemId: order.deck.id, quantity: 1 }] }),
    );
    assert.ok(refund.status === "created");
    assert.equal(refund.refund.amount, 4800);
  });

  test("adds an item's share of tax charged on top of its price", async () => {
    const added = await paidOrder("cs_refund_tax_added", 0, {
      total: 1200,
      isAdded: true,
    });
    const included = await paidOrder("cs_refund_tax_included", 0, {
      total: 1200,
      isAdded: false,
    });
    const refundDeck = async (order: typeof added) => {
      const result = await createOrderRefund(
        db,
        order.storeId,
        order.orderId,
        request({ items: [{ orderItemId: order.deck.id, quantity: 1 }] }),
      );
      assert.ok(result.status === "created");
      return result.refund.amount;
    };
    assert.equal(await refundDeck(added), 6480);
    assert.equal(await refundDeck(included), 6000);
  });

  test("won't refund an amount other than the one the owner was shown", async () => {
    const order = await paidOrder("cs_refund_changed");
    await createOrderRefund(
      db,
      order.storeId,
      order.orderId,
      request({ items: [{ orderItemId: order.deck.id, quantity: 1 }] }),
    );
    assert.equal(
      (
        await createOrderRefund(
          db,
          order.storeId,
          order.orderId,
          request({ mode: "full", expectedAmount: 15000 }),
        )
      ).status,
      "changed",
    );
    assert.equal(
      (
        await createOrderRefund(
          db,
          order.storeId,
          order.orderId,
          request({ mode: "full", expectedAmount: 9000 }),
        )
      ).status,
      "created",
    );
  });

  test("rejects an empty refund and another store's order", async () => {
    const order = await paidOrder("cs_refund_empty");
    assert.equal(
      (await createOrderRefund(db, order.storeId, order.orderId, request({})))
        .status,
      "nothing",
    );
    const rayo = await getStoreBySlug(db, "rayo");
    assert.ok(rayo);
    assert.equal(
      (
        await createOrderRefund(
          db,
          rayo.id,
          order.orderId,
          request({ mode: "full" }),
        )
      ).status,
      "missing",
    );
  });
});

describe("refund sync", () => {
  test("ends a refund made in Stripe in the same state as one made in the dashboard", async () => {
    const viaDashboard = await paidOrder("cs_refund_dashboard");
    const viaStripe = await paidOrder("cs_refund_stripe");
    const deckStock = await inventoryOf(viaDashboard.deck.variantId);
    const wheelsStock = await inventoryOf(viaDashboard.wheels.variantId);

    const ask = request({ mode: "full", restock: true });
    const created = await createOrderRefund(
      db,
      viaDashboard.storeId,
      viaDashboard.orderId,
      ask,
    );
    assert.ok(created.status === "created");
    assert.equal(created.refund.amount, 15000);
    await sync(viaDashboard.paymentIntentId, [
      {
        id: "re_dashboard",
        amount: 15000,
        status: "succeeded",
        orderRefundId: ask.id,
      },
    ]);
    await sync(viaStripe.paymentIntentId, [
      {
        id: "re_stripe",
        amount: 15000,
        status: "succeeded",
        orderRefundId: null,
      },
    ]);

    for (const order of [viaDashboard, viaStripe]) {
      const row = await orderOf(order.orderId);
      assert.equal(row.status, "refunded");
      assert.equal(row.refundedAmount, 15000);
      assert.deepEqual(
        (await itemsOf(order.orderId)).map((item) => [
          item.refundedQuantity,
          item.restockedQuantity,
        ]),
        [
          [1, 1],
          [2, 2],
        ],
      );
      assert.deepEqual(await refundEmails(order.orderId), [{ amount: 15000 }]);
      const refunds = await listOrderRefunds(db, order.storeId, order.orderId);
      assert.equal(refunds.length, 1);
      assert.equal(refunds[0]?.amount, 15000);
    }
    assert.equal(await inventoryOf(viaDashboard.deck.variantId), deckStock + 4);
    assert.equal(
      await inventoryOf(viaDashboard.wheels.variantId),
      wheelsStock + 2,
    );
  });

  test("keeps stock where the owner left it and restocks only what's unrefunded on a later full refund", async () => {
    const order = await paidOrder("cs_refund_no_restock");
    const deckStock = await inventoryOf(order.deck.variantId);
    const wheelsStock = await inventoryOf(order.wheels.variantId);

    const ask = request({
      items: [{ orderItemId: order.deck.id, quantity: 1 }],
      restock: false,
    });
    await createOrderRefund(db, order.storeId, order.orderId, ask);
    const partial = {
      id: "re_partial",
      amount: 6000,
      status: "succeeded",
      orderRefundId: ask.id,
    };
    await sync(order.paymentIntentId, [partial]);
    assert.equal(await inventoryOf(order.deck.variantId), deckStock);

    await sync(order.paymentIntentId, [
      partial,
      {
        id: "re_rest",
        amount: 9000,
        status: "succeeded",
        orderRefundId: null,
      },
    ]);
    assert.equal((await orderOf(order.orderId)).status, "refunded");
    assert.equal(await inventoryOf(order.deck.variantId), deckStock + 1);
    assert.equal(await inventoryOf(order.wheels.variantId), wheelsStock + 1);
    assert.deepEqual(
      (await refundEmails(order.orderId))
        .map((email) => email.amount)
        .sort((a, b) => (a ?? 0) - (b ?? 0)),
      [6000, 9000],
    );
  });

  test("frees a failed refund's amount and items", async () => {
    const order = await paidOrder("cs_refund_failed");
    const ask = request({ mode: "full" });
    await createOrderRefund(db, order.storeId, order.orderId, ask);
    await sync(order.paymentIntentId, [
      {
        id: "re_failed",
        amount: 15000,
        status: "failed",
        orderRefundId: ask.id,
      },
    ]);

    const row = await orderOf(order.orderId);
    assert.equal(row.status, "paid");
    assert.equal(row.refundedAmount, 0);
    assert.equal(
      (
        await createOrderRefund(
          db,
          order.storeId,
          order.orderId,
          request({ mode: "full" }),
        )
      ).status,
      "created",
    );
  });
});

describe("refunds Stripe hasn't settled", () => {
  test("keeps holding a refund Stripe hasn't confirmed until it's settled either way", async () => {
    const order = await paidOrder("cs_refund_unsent");
    const unsent = request({ mode: "full" });
    await createOrderRefund(db, order.storeId, order.orderId, unsent);
    await db
      .update(orderRefunds)
      .set({ createdAt: new Date(Date.now() - 60 * 60 * 1000) })
      .where(eq(orderRefunds.id, unsent.id));

    assert.equal(
      (
        await createOrderRefund(
          db,
          order.storeId,
          order.orderId,
          request({ mode: "full" }),
        )
      ).status,
      "nothing",
    );
    const listed = await listUnsentOrderRefunds(
      db,
      order.storeId,
      order.orderId,
    );
    assert.equal(listed?.stripePaymentIntentId, order.paymentIntentId);
    assert.deepEqual(
      listed?.refunds.map((refund) => refund.id),
      [unsent.id],
    );
    const rayo = await getStoreBySlug(db, "rayo");
    assert.ok(rayo);
    assert.equal(
      await listUnsentOrderRefunds(db, rayo.id, order.orderId),
      null,
    );

    await setOrderRefundStripeId(db, order.storeId, unsent.id, "re_unsent");
    assert.equal(
      await listUnsentOrderRefunds(db, order.storeId, order.orderId),
      null,
    );
    const retried = await createOrderRefund(
      db,
      order.storeId,
      order.orderId,
      unsent,
    );
    assert.ok(retried.status === "existing");
    assert.equal(retried.refund.stripeRefundId, "re_unsent");
  });

  test("applies a refund in flight only once it succeeds, and leaves the order alone when it fails", async () => {
    const order = await paidOrder("cs_refund_in_flight");
    const deckStock = await inventoryOf(order.deck.variantId);
    const ask = request({ cancel: true });
    await createOrderRefund(db, order.storeId, order.orderId, ask);
    const stripeRefund = {
      id: "re_in_flight",
      amount: 15000,
      orderRefundId: ask.id,
    };

    assert.equal(
      await sync(order.paymentIntentId, [
        { ...stripeRefund, status: "pending" },
      ]),
      "partial",
    );
    let row = await orderOf(order.orderId);
    assert.equal(row.status, "paid");
    assert.equal(row.refundedAmount, 0);
    assert.equal(await inventoryOf(order.deck.variantId), deckStock);
    assert.deepEqual(await refundEmails(order.orderId), []);

    await sync(order.paymentIntentId, [{ ...stripeRefund, status: "failed" }]);
    row = await orderOf(order.orderId);
    assert.equal(row.status, "paid");
    assert.equal(row.refundedAmount, 0);
    assert.equal(await inventoryOf(order.deck.variantId), deckStock);
    assert.deepEqual(
      (await itemsOf(order.orderId)).map((item) => item.refundedQuantity),
      [0, 0],
    );
    assert.equal(
      (
        await createOrderRefund(
          db,
          order.storeId,
          order.orderId,
          request({ mode: "full" }),
        )
      ).status,
      "created",
    );
  });
});

describe("cancelling", () => {
  test("cancels an unshipped paid order, refunding it in full with the stock back", async () => {
    const order = await paidOrder("cs_cancel");
    const deckStock = await inventoryOf(order.deck.variantId);
    const ask = request({ cancel: true, reason: "Out of stock" });
    const created = await createOrderRefund(
      db,
      order.storeId,
      order.orderId,
      ask,
    );
    assert.ok(created.status === "created");
    assert.equal(created.refund.amount, 15000);
    assert.equal(created.refund.restock, true);

    assert.equal(
      await sync(order.paymentIntentId, [
        {
          id: "re_cancel",
          amount: 15000,
          status: "succeeded",
          orderRefundId: ask.id,
        },
      ]),
      "canceled",
    );
    const row = await orderOf(order.orderId);
    assert.equal(row.status, "canceled");
    assert.ok(row.canceledAt);
    assert.equal(await inventoryOf(order.deck.variantId), deckStock + 2);
    assert.equal(
      (
        await createOrderRefund(
          db,
          order.storeId,
          order.orderId,
          request({ mode: "full" }),
        )
      ).status,
      "not-refundable",
    );
  });

  test("refunds without restocking a cancel that lands after the order shipped", async () => {
    const order = await paidOrder("cs_cancel_then_ship");
    const deckStock = await inventoryOf(order.deck.variantId);
    const ask = request({ cancel: true });
    await createOrderRefund(db, order.storeId, order.orderId, ask);
    await markOrderShipped(db, order.storeId, order.orderId, null, "user_test");

    assert.equal(
      await sync(order.paymentIntentId, [
        {
          id: "re_cancel_shipped",
          amount: 15000,
          status: "succeeded",
          orderRefundId: ask.id,
        },
      ]),
      "refunded",
    );
    const row = await orderOf(order.orderId);
    assert.equal(row.status, "refunded");
    assert.equal(row.canceledAt, null);
    assert.equal(await inventoryOf(order.deck.variantId), deckStock);
    const [refund] = await listOrderRefunds(db, order.storeId, order.orderId);
    assert.equal(refund?.cancel, false);
    assert.equal(refund?.restock, false);
  });

  test("won't cancel a shipped order", async () => {
    const order = await paidOrder("cs_cancel_shipped");
    await markOrderShipped(db, order.storeId, order.orderId, null, "user_test");
    assert.equal(
      (
        await createOrderRefund(
          db,
          order.storeId,
          order.orderId,
          request({ cancel: true }),
        )
      ).status,
      "shipped",
    );
  });
});
