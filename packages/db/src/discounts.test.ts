import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, test } from "node:test";

import { getCheckoutStore, markOrderPaid, reserveOrder } from "./checkout.ts";
import {
  addDiscountCode,
  deleteDiscountCode,
  type DiscountTerms,
  endDiscountCode,
  findCartDiscountCode,
  getCartDiscountCode,
  getDiscountCode,
  isDiscountCodeTaken,
  listDiscountCodes,
  replaceDiscountCode,
  sharesStripeAccount,
} from "./discounts.ts";
import { getStoreOrder } from "./orders.ts";
import { discountCodes, orders, stores, variants } from "./schema/index.ts";
import { getStoreBySlug } from "./storefront.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

let kickflip: string;
let rayo: string;
let rayoCurrency: string;

before(async () => {
  const kickflipStore = await getStoreBySlug(db, "kickflip");
  const rayoStore = await getStoreBySlug(db, "rayo");
  assert.ok(kickflipStore && rayoStore);
  kickflip = kickflipStore.id;
  rayo = rayoStore.id;
  rayoCurrency = rayoStore.currency;
  await db
    .update(stores)
    .set({ stripeAccountId: "acct_kickflip" })
    .where(eq(stores.id, kickflip));
  await db
    .update(stores)
    .set({ stripeAccountId: "acct_rayo" })
    .where(eq(stores.id, rayo));
  await db.update(variants).set({ inventory: 1000 });
});

beforeEach(async () => {
  await db.update(orders).set({ discountCodeId: null });
  await db.delete(discountCodes);
});

function terms(overrides: Partial<DiscountTerms> = {}): DiscountTerms {
  return {
    code: "SPRING20",
    kind: "percent",
    percentOff: 20,
    amountOff: null,
    currency: "usd",
    minimumAmount: null,
    maxRedemptions: null,
    expiresAt: null,
    ...overrides,
  };
}

let stripeSequence = 0;
function stripeIds(stripeAccountId: string) {
  stripeSequence += 1;
  return {
    stripeAccountId,
    stripeCouponId: `coupon_${stripeSequence}`,
    stripePromotionCodeId: `promo_${stripeSequence}`,
  };
}

async function add(storeId: string, overrides: Partial<DiscountTerms> = {}) {
  const id = await addDiscountCode(
    db,
    storeId,
    randomUUID(),
    terms(overrides),
    stripeIds(storeId === kickflip ? "acct_kickflip" : "acct_rayo"),
  );
  assert.ok(id);
  return id;
}

async function payOrderWithCode(
  storeId: string,
  code: string | null,
  options: { isPaid?: boolean; discountCodeId?: string } = {},
) {
  const [variant] = await db
    .select({ id: variants.id })
    .from(variants)
    .where(eq(variants.storeId, storeId))
    .limit(1);
  assert.ok(variant);

  const stripeAccountId = storeId === kickflip ? "acct_kickflip" : "acct_rayo";
  const orderId = randomUUID();
  const sessionId = `cs_${orderId}`;
  assert.ok(
    await reserveOrder(db, {
      id: orderId,
      storeId,
      stripeAccountId,
      stripeCheckoutSessionId: sessionId,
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
    }),
  );
  if (options.isPaid === false) return orderId;

  assert.ok(
    await markOrderPaid(db, stripeAccountId, {
      sessionId,
      email: "buyer@example.com",
      total: code ? 4800 : 6000,
      stripePaymentIntentId: `pi_${orderId}`,
      shippingAddress: null,
      shippingTotal: 0,
      shippingRateName: null,
      discount: code
        ? {
            code,
            discountCodeId: options.discountCodeId ?? null,
            amount: 1200,
          }
        : null,
      taxTotal: 0,
    }),
  );
  return orderId;
}

describe("discount codes", () => {
  test("records the code and discount on the paid order", async () => {
    const id = await add(kickflip);
    const orderId = await payOrderWithCode(kickflip, "spring20");

    const order = await getStoreOrder(db, kickflip, orderId);
    assert.equal(order?.discountCode, "spring20");
    assert.equal(order?.discountTotal, 1200);
    assert.equal(order?.total, 4800);

    const [row] = await db
      .select({ discountCodeId: orders.discountCodeId })
      .from(orders)
      .where(eq(orders.id, orderId));
    assert.equal(row?.discountCodeId, id);
  });

  test("counts uses from paid orders only", async () => {
    const id = await add(kickflip);
    await payOrderWithCode(kickflip, "SPRING20");
    await payOrderWithCode(kickflip, "SPRING20");
    await payOrderWithCode(kickflip, "SPRING20", { isPaid: false });
    await payOrderWithCode(kickflip, null);

    const [listed] = await listDiscountCodes(db, kickflip);
    assert.equal(listed?.uses, 2);
    assert.equal((await getDiscountCode(db, kickflip, id))?.uses, 2);
  });

  test("keeps a code the order used when a store has none by that name", async () => {
    const orderId = await payOrderWithCode(kickflip, "MADEINSTRIPE");
    const order = await getStoreOrder(db, kickflip, orderId);
    assert.equal(order?.discountCode, "MADEINSTRIPE");
    assert.equal(order?.discountTotal, 1200);
  });

  test("credits the code the buyer redeemed, even after its text is reused", async () => {
    const original = await add(kickflip);
    await deleteDiscountCode(db, kickflip, original);
    const replacement = await add(kickflip);

    const orderId = await payOrderWithCode(kickflip, "SPRING20", {
      discountCodeId: original,
    });
    const [row] = await db
      .select({ discountCodeId: orders.discountCodeId })
      .from(orders)
      .where(eq(orders.id, orderId));
    assert.equal(row?.discountCodeId, original);
    assert.equal((await getDiscountCode(db, kickflip, replacement))?.uses, 0);
  });

  test("credits a code renamed after the buyer applied it", async () => {
    const id = await add(kickflip);
    assert.ok(
      await replaceDiscountCode(
        db,
        kickflip,
        id,
        terms({ code: "SPRING25", percentOff: 25 }),
        stripeIds("acct_kickflip"),
      ),
    );
    await payOrderWithCode(kickflip, "SPRING20", { discountCodeId: id });
    assert.equal((await getDiscountCode(db, kickflip, id))?.uses, 1);
  });

  test("won't credit a code that ended to a same-named code from elsewhere", async () => {
    const ended = await add(kickflip);
    await endDiscountCode(db, kickflip, ended);
    const orderId = await payOrderWithCode(kickflip, "SPRING20");
    const [row] = await db
      .select({ discountCodeId: orders.discountCodeId })
      .from(orders)
      .where(eq(orders.id, orderId));
    assert.equal(row?.discountCodeId, null);
  });

  test("refuses a second live code with the same text in a store", async () => {
    await add(kickflip);
    assert.equal(
      await addDiscountCode(
        db,
        kickflip,
        randomUUID(),
        terms(),
        stripeIds("acct_kickflip"),
      ),
      null,
    );
    assert.equal(await isDiscountCodeTaken(db, kickflip, "SPRING20"), true);
  });

  test("frees the code's text once deleted, while its orders keep their link", async () => {
    const id = await add(kickflip);
    const orderId = await payOrderWithCode(kickflip, "SPRING20");

    assert.ok(await deleteDiscountCode(db, kickflip, id));
    assert.deepEqual(await listDiscountCodes(db, kickflip), []);
    assert.equal(await isDiscountCodeTaken(db, kickflip, "SPRING20"), false);
    const replacement = await add(kickflip);
    assert.notEqual(replacement, id);

    const [row] = await db
      .select({ discountCodeId: orders.discountCodeId })
      .from(orders)
      .where(eq(orders.id, orderId));
    assert.equal(row?.discountCodeId, id);
  });

  test("ends a code once and won't edit it afterwards", async () => {
    const id = await add(kickflip);
    assert.deepEqual(await endDiscountCode(db, kickflip, id), {
      stripeAccountId: "acct_kickflip",
      stripeCouponId: `coupon_${stripeSequence}`,
      stripePromotionCodeId: `promo_${stripeSequence}`,
    });
    assert.equal(await endDiscountCode(db, kickflip, id), null);
    assert.equal(
      await replaceDiscountCode(
        db,
        kickflip,
        id,
        terms({ percentOff: 30 }),
        stripeIds("acct_kickflip"),
      ),
      false,
    );
  });

  test("refuses values Stripe can't take", async () => {
    await assert.rejects(add(kickflip, { percentOff: 0 }));
    await assert.rejects(add(kickflip, { percentOff: 101 }));
    await assert.rejects(
      add(kickflip, { kind: "amount", amountOff: 500, percentOff: 20 }),
    );
    await assert.rejects(add(kickflip, { minimumAmount: 0 }));
    await assert.rejects(add(kickflip, { maxRedemptions: 0 }));
    await assert.rejects(add(kickflip, { code: "spring 20" }));
    await assert.rejects(add(kickflip, { code: "SPRING_20" }));
  });
});

describe("checkout's promotion code field", () => {
  test("shows only while the store has a code that hasn't ended or expired", async () => {
    assert.equal(
      (await getCheckoutStore(db, kickflip))?.hasDiscountCodes,
      false,
    );

    await add(kickflip, {
      code: "PAST",
      expiresAt: new Date(Date.now() - 60_000),
    });
    assert.equal(
      (await getCheckoutStore(db, kickflip))?.hasDiscountCodes,
      false,
    );

    const ended = await add(kickflip, { code: "ENDED" });
    await endDiscountCode(db, kickflip, ended);
    assert.equal(
      (await getCheckoutStore(db, kickflip))?.hasDiscountCodes,
      false,
    );

    const deleted = await add(kickflip, { code: "GONE" });
    await deleteDiscountCode(db, kickflip, deleted);
    assert.equal(
      (await getCheckoutStore(db, kickflip))?.hasDiscountCodes,
      false,
    );

    await add(kickflip, {
      code: "LATER",
      expiresAt: new Date(Date.now() + 60_000),
    });
    assert.equal(
      (await getCheckoutStore(db, kickflip))?.hasDiscountCodes,
      true,
    );
    assert.equal((await getCheckoutStore(db, rayo))?.hasDiscountCodes, false);
  });

  test("stays on while another store uses the same Stripe account", async () => {
    await add(kickflip);
    await db
      .update(stores)
      .set({ stripeAccountId: "acct_kickflip" })
      .where(eq(stores.id, rayo));
    try {
      assert.equal(
        await sharesStripeAccount(db, {
          id: kickflip,
          stripeAccountId: "acct_kickflip",
        }),
        true,
      );
      assert.equal(
        (await getCheckoutStore(db, kickflip))?.hasDiscountCodes,
        true,
      );
      assert.equal((await getCheckoutStore(db, rayo))?.hasDiscountCodes, false);
    } finally {
      await db
        .update(stores)
        .set({ stripeAccountId: "acct_rayo" })
        .where(eq(stores.id, rayo));
    }
  });
});

describe("codes buyers enter in the cart", () => {
  test("finds a store's own code with how often it was used", async () => {
    const id = await add(kickflip, { maxRedemptions: 5 });
    await payOrderWithCode(kickflip, "SPRING20");
    await payOrderWithCode(kickflip, "SPRING20", { isPaid: false });

    const found = await findCartDiscountCode(db, kickflip, "SPRING20");
    assert.equal(found?.id, id);
    assert.equal(found?.uses, 1);
    assert.equal(found?.stripePromotionCodeId.startsWith("promo_"), true);
    assert.equal(
      await findCartDiscountCode(db, kickflip, "spring20"),
      undefined,
    );
    assert.equal(await findCartDiscountCode(db, kickflip, "OTHER"), undefined);
  });

  test("loads an applied code by its ID, only for its own store", async () => {
    const id = await add(kickflip);
    assert.equal(
      (await getCartDiscountCode(db, kickflip, id))?.code,
      "SPRING20",
    );
    assert.equal(await getCartDiscountCode(db, rayo, id), undefined);
    await deleteDiscountCode(db, kickflip, id);
    assert.ok((await getCartDiscountCode(db, kickflip, id))?.deletedAt);
    assert.equal(
      await findCartDiscountCode(db, kickflip, "SPRING20"),
      undefined,
    );
  });

  test("won't find another store's code, even on a shared Stripe account", async () => {
    await add(kickflip, { code: "ONLYKICKFLIP" });
    await db
      .update(stores)
      .set({ stripeAccountId: "acct_kickflip", currency: "usd" })
      .where(eq(stores.id, rayo));
    try {
      assert.equal(
        await findCartDiscountCode(db, rayo, "ONLYKICKFLIP"),
        undefined,
      );
    } finally {
      await db
        .update(stores)
        .set({ stripeAccountId: "acct_rayo", currency: rayoCurrency })
        .where(eq(stores.id, rayo));
    }
  });

  test("leaves out deleted codes and codes from an old account or currency", async () => {
    const deleted = await add(kickflip, { code: "GONE" });
    await deleteDiscountCode(db, kickflip, deleted);
    assert.equal(await findCartDiscountCode(db, kickflip, "GONE"), undefined);

    await add(kickflip, {
      code: "EUROS",
      kind: "amount",
      percentOff: null,
      amountOff: 500,
      currency: "eur",
    });
    assert.equal(await findCartDiscountCode(db, kickflip, "EUROS"), undefined);

    await add(kickflip, { code: "OLDACCOUNT" });
    await db
      .update(stores)
      .set({ stripeAccountId: "acct_kickflip_new" })
      .where(eq(stores.id, kickflip));
    try {
      assert.equal(
        await findCartDiscountCode(db, kickflip, "OLDACCOUNT"),
        undefined,
      );
    } finally {
      await db
        .update(stores)
        .set({ stripeAccountId: "acct_kickflip" })
        .where(eq(stores.id, kickflip));
    }
  });

  test("still finds ended and expired codes, so the cart can say why", async () => {
    const ended = await add(kickflip, { code: "ENDED" });
    await endDiscountCode(db, kickflip, ended);
    await add(kickflip, {
      code: "PAST",
      expiresAt: new Date(Date.now() - 60_000),
    });
    assert.ok((await findCartDiscountCode(db, kickflip, "ENDED"))?.endedAt);
    assert.ok((await findCartDiscountCode(db, kickflip, "PAST"))?.expiresAt);
  });
});

describe("discount codes across stores", () => {
  test("keeps each store's codes, edits and uses to itself", async () => {
    const kickflipCode = await add(kickflip);
    const rayoCode = await add(rayo);

    assert.deepEqual(
      (await listDiscountCodes(db, rayo)).map((code) => code.id),
      [rayoCode],
    );
    assert.equal(await getDiscountCode(db, rayo, kickflipCode), undefined);
    assert.equal(
      await replaceDiscountCode(
        db,
        rayo,
        kickflipCode,
        terms({ percentOff: 90 }),
        stripeIds("acct_rayo"),
      ),
      false,
    );
    assert.equal(await endDiscountCode(db, rayo, kickflipCode), null);
    assert.equal(await deleteDiscountCode(db, rayo, kickflipCode), null);
    assert.equal(
      (await getDiscountCode(db, kickflip, kickflipCode))?.percentOff,
      20,
    );

    const rayoOrder = await payOrderWithCode(rayo, "SPRING20");
    const [row] = await db
      .select({ discountCodeId: orders.discountCodeId })
      .from(orders)
      .where(eq(orders.id, rayoOrder));
    assert.equal(row?.discountCodeId, rayoCode);
    assert.equal((await getDiscountCode(db, kickflip, kickflipCode))?.uses, 0);
    assert.equal((await getDiscountCode(db, rayo, rayoCode))?.uses, 1);
  });

  test("won't point an order at another store's code", async () => {
    const kickflipCode = await add(kickflip, { code: "ONLYKICKFLIP" });
    const rayoOrder = await payOrderWithCode(rayo, "ONLYKICKFLIP", {
      discountCodeId: kickflipCode,
    });

    const [row] = await db
      .select({ discountCodeId: orders.discountCodeId })
      .from(orders)
      .where(eq(orders.id, rayoOrder));
    assert.equal(row?.discountCodeId, null);
    assert.equal((await getDiscountCode(db, kickflip, kickflipCode))?.uses, 0);

    await assert.rejects(
      db
        .update(orders)
        .set({ discountCodeId: kickflipCode })
        .where(eq(orders.id, rayoOrder)),
    );
  });
});
