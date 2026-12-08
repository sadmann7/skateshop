import { and, eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import { getStoreAnalytics } from "./analytics.ts";
import { getOwnerStore } from "./dashboard.ts";
import {
  collectionTranslations,
  orderItems,
  orders,
  productCollections,
  variants,
} from "./schema/index.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

let sessionCount = 0;

async function insertOrder(
  storeId: string,
  values: Partial<typeof orders.$inferInsert> & { paidAt: Date | null },
  items: { variantId: string; quantity: number; refundedQuantity?: number }[],
) {
  sessionCount += 1;
  const lines = await Promise.all(
    items.map(async (item) => {
      const [variant] = await db
        .select({ name: variants.name, price: variants.price })
        .from(variants)
        .where(eq(variants.id, item.variantId));
      assert.ok(variant);
      return { ...item, ...variant };
    }),
  );
  const subtotal = lines.reduce(
    (sum, line) => sum + line.price * line.quantity,
    0,
  );
  const [order] = await db
    .insert(orders)
    .values({
      storeId,
      status: "paid",
      locale: "en",
      currency: "usd",
      subtotal,
      total: subtotal - (values.discountTotal ?? 0),
      stripeAccountId: "acct_an",
      stripeCheckoutSessionId: `cs_an_${sessionCount}`,
      createdAt: values.paidAt ?? undefined,
      ...values,
    })
    .returning({ id: orders.id });
  assert.ok(order);
  await db.insert(orderItems).values(
    lines.map((line) => ({
      orderId: order.id,
      storeId,
      variantId: line.variantId,
      productName: "Ordered name",
      variantName: line.name,
      unitPrice: line.price,
      quantity: line.quantity,
      refundedQuantity: line.refundedQuantity ?? 0,
    })),
  );
  return order.id;
}

async function variantBySku(sku: string) {
  const [variant] = await db
    .select({
      id: variants.id,
      price: variants.price,
      productId: variants.productId,
    })
    .from(variants)
    .where(eq(variants.sku, sku));
  assert.ok(variant);
  return variant;
}

describe("getStoreAnalytics", () => {
  test("ranks sellers, splits sales by country, language, collection and code, and counts new and returning buyers for one store", async () => {
    const kickflip = await getOwnerStore(db, "user_test", "kickflip");
    const rayo = await getOwnerStore(db, "user_test", "rayo");
    assert.ok(kickflip && rayo);

    const now = new Date("2026-12-06T15:00:00Z");
    const grip = await variantBySku("KF-GRIP");
    const deck = await variantBySku("KF-DECK-825");
    const [rayoVariant] = await db
      .select({ id: variants.id })
      .from(variants)
      .where(eq(variants.storeId, rayo.id))
      .limit(1);
    assert.ok(rayoVariant);

    await insertOrder(
      kickflip.id,
      {
        email: "Returning@example.com",
        paidAt: new Date("2026-09-01T10:00:00Z"),
      },
      [{ variantId: grip.id, quantity: 1 }],
    );
    await insertOrder(
      kickflip.id,
      {
        email: "returning@example.com",
        paidAt: new Date("2026-12-01T10:00:00Z"),
        shippingAddress: {
          name: "R",
          line1: "1 Main",
          city: "Austin",
          postalCode: "78701",
          country: "US",
        },
        discountCode: "kick10",
        discountTotal: 500,
      },
      [{ variantId: grip.id, quantity: 4 }],
    );
    await insertOrder(
      kickflip.id,
      {
        email: "new@example.com",
        locale: "es",
        paidAt: new Date("2026-12-05T10:00:00Z"),
        status: "fulfilled",
        refundedAmount: deck.price,
        shippingAddress: {
          name: "N",
          line1: "2 Calle",
          city: "Madrid",
          postalCode: "28001",
          country: "es",
        },
      },
      [{ variantId: deck.id, quantity: 2, refundedQuantity: 1 }],
    );
    await insertOrder(
      kickflip.id,
      {
        email: "canceled@example.com",
        status: "canceled",
        paidAt: new Date("2026-12-04T10:00:00Z"),
        refundedAmount: grip.price,
      },
      [{ variantId: grip.id, quantity: 1, refundedQuantity: 1 }],
    );
    await insertOrder(
      kickflip.id,
      {
        email: "expired@example.com",
        status: "canceled",
        paidAt: null,
        createdAt: new Date("2026-12-04T10:00:00Z"),
      },
      [{ variantId: grip.id, quantity: 3 }],
    );
    await insertOrder(
      kickflip.id,
      {
        email: "pending@example.com",
        status: "pending",
        paidAt: new Date("2026-12-05T10:00:00Z"),
      },
      [{ variantId: deck.id, quantity: 9 }],
    );
    await insertOrder(
      rayo.id,
      { email: "new@example.com", paidAt: new Date("2026-12-05T10:00:00Z") },
      [{ variantId: rayoVariant.id, quantity: 5 }],
    );

    const [deckCollection] = await db
      .select({
        collectionId: productCollections.collectionId,
        name: collectionTranslations.name,
      })
      .from(productCollections)
      .innerJoin(
        collectionTranslations,
        and(
          eq(
            collectionTranslations.collectionId,
            productCollections.collectionId,
          ),
          eq(collectionTranslations.locale, kickflip.defaultLocale),
        ),
      )
      .where(eq(productCollections.productId, deck.productId))
      .limit(1);

    const analytics = await getStoreAnalytics(db, kickflip, { now });

    const gross = grip.price * 4 - 500 + deck.price * 2 + grip.price;
    const refunded = deck.price + grip.price;
    assert.equal(analytics.totals.orders, 3);
    assert.equal(analytics.totals.gross, gross);
    assert.equal(analytics.totals.refunded, refunded);
    assert.equal(analytics.totals.net, gross - refunded);
    assert.equal(analytics.totals.discounts, 500);
    assert.equal(analytics.previousTotals.orders, 0);
    assert.equal(analytics.series.length, 30);
    assert.equal(
      analytics.series.find((point) => point.key === "2026-12-05")?.refunded,
      deck.price,
    );

    assert.deepEqual(
      analytics.bestSellers.products.units.map((row) => [row.units, row.key]),
      [
        [4, grip.productId],
        [1, deck.productId],
      ],
    );
    assert.equal(analytics.bestSellers.products.units[0]?.name, "Grip Tape");
    assert.equal(
      analytics.bestSellers.variants.revenue.find((row) => row.key === deck.id)
        ?.revenue,
      deck.price,
    );

    assert.deepEqual(
      analytics.countries
        .map((row) => row.country ?? "")
        .sort((a, b) => a.localeCompare(b)),
      ["", "ES", "US"],
    );
    assert.deepEqual(
      analytics.languages
        .map((row) => [row.locale, row.orders] as const)
        .sort((a, b) => a[0].localeCompare(b[0])),
      [
        ["en", 2],
        ["es", 1],
      ],
    );
    assert.ok(deckCollection);
    assert.equal(
      analytics.collections.find(
        (row) => row.collectionId === deckCollection.collectionId,
      )?.name,
      deckCollection.name,
    );

    assert.deepEqual(analytics.discountCodes, [
      { code: "KICK10", orders: 1, net: grip.price * 4 - 500, discount: 500 },
    ]);
    assert.deepEqual(analytics.buyers, {
      new: { buyers: 2, net: deck.price },
      returning: { buyers: 1, net: grip.price * 4 - 500 },
    });

    const empty = await getStoreAnalytics(db, kickflip, {
      now: new Date("2027-06-01T00:00:00Z"),
      range: "7d",
    });
    assert.equal(empty.totals.orders, 0);
    assert.equal(empty.bestSellers.products.revenue.length, 0);
    assert.equal(empty.series.length, 7);

    const year = await getStoreAnalytics(db, kickflip, { now, range: "12m" });
    assert.equal(year.totals.orders, 4);
    assert.equal(year.unit, "month");
  });
});
