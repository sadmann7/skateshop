import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, test } from "node:test";

import {
  cancelOrder,
  markOrderPaid,
  reserveOrder,
  syncOrderRefund,
} from "./checkout.ts";
import {
  activateGiftCard,
  addGiftCard,
  generateGiftCardCode,
  getGiftCard,
  getGiftCardSettings,
  type GiftCardPurchase,
  listGiftCards,
  maskGiftCardCode,
  normalizeGiftCardCode,
  reserveGiftCardOrder,
  setGiftCardDisabled,
  updateGiftCardSettings,
} from "./gift-cards.ts";
import { claimOrderEmail, listUnsentOrderEmails } from "./order-emails.ts";
import { giftCards, orders, stores, variants } from "./schema/index.ts";
import { getStoreBySlug } from "./storefront.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

let kickflip: string;
let rayo: string;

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
});

beforeEach(async () => {
  await db.delete(giftCards);
  await db.delete(orders);
  await updateGiftCardSettings(db, kickflip, {
    hasGiftCards: true,
    amounts: [2500, 5000],
  });
});

async function addActiveCard(storeId: string, amount = 5000) {
  const card = await addGiftCard(db, {
    storeId,
    currency: "usd",
    amount,
    locale: "en",
    recipientEmail: "maya@example.com",
  });
  assert.ok(await activateGiftCard(db, { id: card.id, storeId }));
  return card;
}

describe("gift card codes", () => {
  test("generates four groups of four characters that read back the same", () => {
    const code = generateGiftCardCode();
    assert.match(code, /^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/);
    assert.equal(normalizeGiftCardCode(code), code);
    assert.equal(
      normalizeGiftCardCode(code.toLowerCase().replaceAll("-", " ")),
      code,
    );
  });

  test("rejects anything that can't be a card code", () => {
    assert.equal(normalizeGiftCardCode("SPRING20"), null);
    assert.equal(normalizeGiftCardCode("ABCD-EFGH-JKLM-NPQ!"), null);
    assert.equal(normalizeGiftCardCode("ABCD-EFGH-JKLM-NPQRS"), null);
  });

  test("masks all but the last group", () => {
    assert.equal(maskGiftCardCode("ABCD-EFGH-JKLM-NPQR"), "•••• NPQR");
  });
});

describe("gift card settings", () => {
  test("saves amounts smallest first and stays off without amounts", async () => {
    await updateGiftCardSettings(db, kickflip, {
      hasGiftCards: true,
      amounts: [10_000, 2500, 5000, 2500],
    });
    assert.deepEqual(await getGiftCardSettings(db, kickflip), {
      hasGiftCards: true,
      amounts: [2500, 5000, 10_000],
    });

    await updateGiftCardSettings(db, kickflip, {
      hasGiftCards: true,
      amounts: [],
    });
    assert.deepEqual(await getGiftCardSettings(db, kickflip), {
      hasGiftCards: false,
      amounts: [],
    });
  });
});

describe("gift cards in the dashboard", () => {
  test("activates a card once, with its full amount as the balance", async () => {
    const card = await addGiftCard(db, {
      storeId: kickflip,
      currency: "usd",
      amount: 5000,
      locale: "en",
    });
    assert.equal(await getGiftCard(db, kickflip, card.id), undefined);

    assert.ok(await activateGiftCard(db, { id: card.id, storeId: kickflip }));
    assert.equal(
      await activateGiftCard(db, { id: card.id, storeId: kickflip }),
      false,
    );
    const detail = await getGiftCard(db, kickflip, card.id);
    assert.equal(detail?.balance, 5000);
    assert.deepEqual(
      detail?.history.map((entry) => [entry.kind, entry.amount]),
      [["issued", 5000]],
    );
  });

  test("lists only a store's own activated cards", async () => {
    const active = await addActiveCard(kickflip);
    await addGiftCard(db, {
      storeId: kickflip,
      currency: "usd",
      amount: 2500,
      locale: "en",
    });
    await addActiveCard(rayo);

    const cards = await listGiftCards(db, kickflip);
    assert.deepEqual(
      cards.map((card) => card.id),
      [active.id],
    );
    assert.equal(cards[0]?.lastUsedAt, null);
    assert.equal(await getGiftCard(db, rayo, active.id), undefined);
  });

  test("disables and turns a card back on, only in its own store", async () => {
    const card = await addActiveCard(kickflip);
    assert.equal(await setGiftCardDisabled(db, rayo, card.id, true), false);
    assert.ok(await setGiftCardDisabled(db, kickflip, card.id, true));
    const [disabled] = await db
      .select({ disabledAt: giftCards.disabledAt })
      .from(giftCards)
      .where(eq(giftCards.id, card.id));
    assert.ok(disabled?.disabledAt);

    assert.ok(await setGiftCardDisabled(db, kickflip, card.id, false));
    assert.equal((await getGiftCard(db, kickflip, card.id))?.disabledAt, null);
  });
});

let sessionSequence = 0;

function purchase(overrides: Partial<GiftCardPurchase> = {}): GiftCardPurchase {
  sessionSequence += 1;
  return {
    id: randomUUID(),
    storeId: kickflip,
    stripeAccountId: "acct_kickflip",
    stripeCheckoutSessionId: `cs_gift_${sessionSequence}`,
    locale: "es",
    currency: "usd",
    amount: 5000,
    itemName: "Gift card",
    itemDescription: "$50.00",
    recipientEmail: "maya@example.com",
    recipientName: "Maya",
    senderName: "Sam",
    message: "Happy birthday!",
    ...overrides,
  };
}

function paid(sessionId: string, total = 5000) {
  return {
    sessionId,
    email: "sam@example.com",
    total,
    stripePaymentIntentId: `pi_${sessionId}`,
    shippingAddress: null,
    shippingTotal: 0,
    shippingRateName: null,
    discount: null,
    taxTotal: 0,
  };
}

async function cardOf(orderId: string) {
  const [card] = await db
    .select()
    .from(giftCards)
    .where(eq(giftCards.orderId, orderId));
  assert.ok(card);
  return card;
}

describe("buying a gift card", () => {
  test("refuses an amount or store that isn't selling cards", async () => {
    assert.equal(
      await reserveGiftCardOrder(db, purchase({ amount: 10_000 })),
      false,
    );
    assert.equal(
      await reserveGiftCardOrder(db, purchase({ currency: "eur" })),
      false,
    );
    await updateGiftCardSettings(db, kickflip, {
      hasGiftCards: false,
      amounts: [5000],
    });
    assert.equal(await reserveGiftCardOrder(db, purchase()), false);
    assert.deepEqual(await db.select().from(giftCards), []);
  });

  test("keeps the card unusable until the order is paid, then activates it once and emails the recipient", async () => {
    const order = purchase();
    assert.ok(await reserveGiftCardOrder(db, order));
    const pending = await cardOf(order.id);
    assert.equal(pending.activatedAt, null);
    assert.equal(pending.balance, 0);

    assert.ok(
      await markOrderPaid(
        db,
        "acct_kickflip",
        paid(order.stripeCheckoutSessionId),
      ),
    );
    assert.equal(
      await markOrderPaid(
        db,
        "acct_kickflip",
        paid(order.stripeCheckoutSessionId),
      ),
      false,
    );
    const card = await cardOf(order.id);
    assert.equal(card.balance, 5000);
    assert.ok(card.activatedAt);
    const detail = await getGiftCard(db, kickflip, card.id);
    assert.deepEqual(
      detail?.history.map((entry) => [entry.kind, entry.amount]),
      [["issued", 5000]],
    );

    const emailIds = await listUnsentOrderEmails(db, {
      storeId: kickflip,
      orderId: order.id,
    });
    const claimed = await Promise.all(
      emailIds.map((emailId) => claimOrderEmail(db, emailId)),
    );
    const giftEmail = claimed.find(
      (email) => email && email !== "skipped" && email.kind === "gift_card",
    );
    assert.ok(giftEmail && giftEmail !== "skipped");
    assert.deepEqual(giftEmail.recipient, {
      email: "maya@example.com",
      locale: "es",
    });
    assert.equal(giftEmail.giftCard?.code, card.code);
    assert.equal(giftEmail.giftCard?.message, "Happy birthday!");
    const receipt = claimed.find(
      (email) =>
        email && email !== "skipped" && email.kind === "order_confirmation",
    );
    assert.ok(receipt && receipt !== "skipped");
    assert.equal(receipt.recipient.email, "sam@example.com");
    assert.equal(receipt.giftCard, null);
  });

  test("never activates the card of an order that wasn't paid", async () => {
    const order = purchase();
    assert.ok(await reserveGiftCardOrder(db, order));
    assert.ok(
      await cancelOrder(db, "acct_kickflip", order.stripeCheckoutSessionId),
    );
    const card = await cardOf(order.id);
    assert.equal(card.activatedAt, null);
    assert.deepEqual(await listGiftCards(db, kickflip), []);
  });
});

async function paidCard() {
  const order = purchase();
  assert.ok(await reserveGiftCardOrder(db, order));
  assert.ok(
    await markOrderPaid(
      db,
      "acct_kickflip",
      paid(order.stripeCheckoutSessionId),
    ),
  );
  return order;
}

function refund(order: GiftCardPurchase, amountRefunded: number) {
  return syncOrderRefund(db, "acct_kickflip", {
    paymentIntentId: `pi_${order.stripeCheckoutSessionId}`,
    amount: 5000,
    amountRefunded,
    isFullyRefunded: amountRefunded >= 5000,
    refunds: [
      {
        id: `re_${order.id}_${amountRefunded}`,
        amount: amountRefunded,
        status: "succeeded",
        orderRefundId: null,
      },
    ],
  });
}

describe("refunding a gift card purchase", () => {
  test("takes a partial refund off the balance once", async () => {
    const order = await paidCard();
    assert.equal(await refund(order, 2000), "partial");
    assert.equal(await refund(order, 2000), "partial");
    assert.equal((await cardOf(order.id)).balance, 3000);

    assert.equal(await refund(order, 5000), "refunded");
    const card = await cardOf(order.id);
    assert.equal(card.balance, 0);
    const detail = await getGiftCard(db, kickflip, card.id);
    assert.deepEqual(
      detail?.history.map((entry) => [entry.kind, entry.amount]),
      [
        ["issued", 5000],
        ["voided", -2000],
        ["voided", -3000],
      ],
    );
  });

  test("never takes the balance below zero when the card was already spent", async () => {
    const order = await paidCard();
    const card = await cardOf(order.id);
    await db
      .update(giftCards)
      .set({ balance: 1000 })
      .where(eq(giftCards.id, card.id));

    assert.equal(await refund(order, 5000), "refunded");
    assert.equal((await cardOf(order.id)).balance, 0);
  });

  test("takes back what a later release returns to a card whose purchase was refunded", async () => {
    const order = await paidCard();
    const card = await cardOf(order.id);
    const [variant] = await db
      .select({ id: variants.id })
      .from(variants)
      .where(eq(variants.storeId, kickflip))
      .limit(1);
    assert.ok(variant);
    await db
      .update(variants)
      .set({ inventory: 100 })
      .where(eq(variants.id, variant.id));
    assert.ok(
      await reserveOrder(db, {
        id: randomUUID(),
        storeId: kickflip,
        stripeAccountId: "acct_kickflip",
        stripeCheckoutSessionId: "cs_spend_refunded_card",
        locale: "en",
        currency: "usd",
        items: [
          {
            variantId: variant.id,
            productName: "Classic Deck",
            variantName: "8.0",
            unitPrice: 6000,
            quantity: 1,
          },
        ],
        giftCard: { id: card.id, amount: 5000 },
      }),
    );

    assert.equal(await refund(order, 5000), "refunded");
    assert.equal((await cardOf(order.id)).balance, 0);
    await cancelOrder(db, "acct_kickflip", "cs_spend_refunded_card");

    assert.equal((await cardOf(order.id)).balance, 0);
    const detail = await getGiftCard(db, kickflip, card.id);
    assert.deepEqual(
      detail?.history.map((entry) => [entry.kind, entry.amount]),
      [
        ["issued", 5000],
        ["redeemed", -5000],
        ["released", 5000],
        ["voided", -5000],
      ],
    );
  });
});
