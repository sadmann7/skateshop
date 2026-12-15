import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";

import { markOrderPaid, markOrderShipped, reserveOrder } from "./checkout.ts";
import {
  createProductReview,
  getStoreReview,
  listProductRatings,
  listProductReviews,
  listStoreReviews,
  parseReviewInput,
  setReviewHidden,
} from "./reviews.ts";
import * as schema from "./schema/index.ts";
import { getStoreBySlug, listStoreProducts } from "./storefront.ts";
import { createTestDb } from "./testing.ts";

const { orders, stores, users, variants } = schema;

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

const ownerId = "user_review_owner";

before(async () => {
  await db.insert(users).values({ id: ownerId, email: "owner@example.com" });
  await db
    .update(stores)
    .set({ stripeAccountId: "acct_rayo", ownerId })
    .where(eq(stores.slug, "rayo"));
});

async function getRayo() {
  const store = await getStoreBySlug(db, "rayo");
  assert.ok(store);
  const storeVariants = await db
    .select({ id: variants.id, productId: variants.productId })
    .from(variants)
    .where(eq(variants.storeId, store.id));
  const [first, second] = [
    ...new Map(storeVariants.map((v) => [v.productId, v])).values(),
  ];
  assert.ok(first && second);
  return { store, first, second };
}

async function placeOrder(sessionId: string, { isShipped = true } = {}) {
  const { store, first } = await getRayo();
  const orderId = randomUUID();
  assert.ok(
    await reserveOrder(db, {
      id: orderId,
      storeId: store.id,
      stripeAccountId: "acct_rayo",
      stripeCheckoutSessionId: sessionId,
      locale: "es",
      currency: "aed",
      items: [
        {
          variantId: first.id,
          productName: "Rayo Deck",
          variantName: "8.25",
          unitPrice: 22500,
          quantity: 1,
        },
      ],
    }),
  );
  assert.ok(
    await markOrderPaid(db, "acct_rayo", {
      sessionId,
      email: "buyer@example.com",
      total: 22500,
      stripePaymentIntentId: `pi_${sessionId}`,
      shippingAddress: null,
      shippingTotal: 0,
      shippingRateName: null,
      discount: null,
      taxTotal: 0,
    }),
  );
  if (isShipped) {
    assert.ok(await markOrderShipped(db, store.id, orderId, null, ownerId));
  }
  const [order] = await db
    .select({ statusToken: orders.statusToken })
    .from(orders)
    .where(eq(orders.id, orderId));
  assert.ok(order);
  return { orderId, token: order.statusToken };
}

function review(productId: string, rating: number) {
  const parsed = parseReviewInput({
    productId,
    rating,
    authorName: "  Ana  ",
    body: " Great deck. ",
    locale: "es",
  });
  assert.ok("review" in parsed);
  return parsed.review;
}

describe("parseReviewInput", () => {
  const input = {
    productId: randomUUID(),
    rating: 4,
    authorName: "Ana",
    body: "",
    locale: "en",
  };

  test("trims the name and body and drops an empty body", () => {
    assert.deepEqual(parseReviewInput({ ...input, authorName: "  Ana  B " }), {
      review: { ...input, authorName: "Ana B", body: null },
    });
  });

  test("rejects a rating outside one to five, a blank name and a long body", () => {
    for (const rating of [0, 6, 2.5, Number.NaN]) {
      assert.deepEqual(parseReviewInput({ ...input, rating }), {
        error: "rating",
      });
    }
    assert.deepEqual(parseReviewInput({ ...input, authorName: "  " }), {
      error: "authorName",
    });
    assert.deepEqual(
      parseReviewInput({ ...input, authorName: "a".repeat(61) }),
      { error: "authorName" },
    );
    assert.deepEqual(parseReviewInput({ ...input, body: "a".repeat(2001) }), {
      error: "body",
    });
  });
});

describe("product reviews", () => {
  test("only a fulfilled order can review, once per product", async () => {
    const { store, first } = await getRayo();
    const unshipped = await placeOrder("cs_review_unshipped", {
      isShipped: false,
    });
    assert.deepEqual(
      await createProductReview(
        db,
        store.id,
        unshipped.token,
        review(first.productId, 5),
      ),
      { status: "notFulfilled" },
    );

    const shipped = await placeOrder("cs_review_shipped");
    const created = await createProductReview(
      db,
      store.id,
      shipped.token,
      review(first.productId, 5),
    );
    assert.equal(created.status, "created");
    assert.deepEqual(
      await createProductReview(
        db,
        store.id,
        shipped.token,
        review(first.productId, 1),
      ),
      { status: "alreadyReviewed" },
    );
  });

  test("refuses a product the order doesn't hold, or another store's order", async () => {
    const { store, second } = await getRayo();
    const { token } = await placeOrder("cs_review_other_product");
    assert.deepEqual(
      await createProductReview(
        db,
        store.id,
        token,
        review(second.productId, 4),
      ),
      { status: "notFound" },
    );

    const kickflip = await getStoreBySlug(db, "kickflip");
    assert.ok(kickflip);
    const { first } = await getRayo();
    assert.deepEqual(
      await createProductReview(
        db,
        kickflip.id,
        token,
        review(first.productId, 4),
      ),
      { status: "notFound" },
    );
  });

  test("averages visible reviews and leaves hidden ones out", async () => {
    const { store, first } = await getRayo();
    const { token } = await placeOrder("cs_review_average");
    const created = await createProductReview(
      db,
      store.id,
      token,
      review(first.productId, 2),
    );
    assert.ok(created.status === "created");

    const initial = await listProductRatings(db, store.id, [first.productId]);
    assert.ok((initial.get(first.productId)?.count ?? 0) >= 2);

    const kickflip = await getStoreBySlug(db, "kickflip");
    assert.ok(kickflip);
    assert.equal(
      await setReviewHidden(db, kickflip.id, created.id, true),
      false,
    );
    assert.equal(await setReviewHidden(db, store.id, created.id, true), true);

    const afterHide = await listProductRatings(db, store.id, [first.productId]);
    assert.equal(
      afterHide.get(first.productId)?.count,
      (initial.get(first.productId)?.count ?? 0) - 1,
    );
    const visible = await listProductReviews(db, store.id, first.productId);
    assert.ok(visible.every((item) => item.id !== created.id));

    const owned = await getStoreReview(db, store.id, created.id);
    assert.ok(owned?.hiddenAt);
    assert.equal(await getStoreReview(db, kickflip.id, created.id), undefined);
    assert.ok(
      (await listStoreReviews(db, store.id)).some(
        (item) => item.id === created.id,
      ),
    );

    const tiles = await listStoreProducts(db, store, "es");
    const tile = tiles.find((item) => item.id === first.productId);
    assert.deepEqual(tile?.rating, afterHide.get(first.productId));
  });
});
