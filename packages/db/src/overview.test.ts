import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import { getOwnerStore } from "./dashboard.ts";
import { getStoreOverview } from "./overview.ts";
import { orderItems, orders, products, variants } from "./schema/index.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

describe("getStoreOverview", () => {
  test("aggregates 30-day paid sales, previous window, daily buckets and low-stock variants for one store", async () => {
    const kickflip = await getOwnerStore(db, "user_test", "kickflip");
    const rayo = await getOwnerStore(db, "user_test", "rayo");
    assert.ok(kickflip);
    assert.ok(rayo);

    const now = new Date("2026-12-06T15:00:00Z");

    const [paidToday] = await db
      .insert(orders)
      .values({
        storeId: kickflip.id,
        status: "paid",
        email: "today@example.com",
        locale: "en",
        currency: "usd",
        subtotal: 6998,
        total: 6998,
        stripeAccountId: "acct_kf",
        stripeCheckoutSessionId: "cs_ov_today",
        paidAt: new Date("2026-12-06T10:00:00Z"),
        createdAt: new Date("2026-12-06T09:58:00Z"),
      })
      .returning({ id: orders.id });

    const [paidPrev] = await db
      .insert(orders)
      .values({
        storeId: kickflip.id,
        status: "paid",
        email: "prev@example.com",
        locale: "en",
        currency: "usd",
        subtotal: 5000,
        total: 5000,
        stripeAccountId: "acct_kf",
        stripeCheckoutSessionId: "cs_ov_prev",
        paidAt: new Date("2026-10-25T10:00:00Z"),
        createdAt: new Date("2026-10-25T09:58:00Z"),
      })
      .returning({ id: orders.id });

    await db.insert(orders).values([
      {
        storeId: kickflip.id,
        status: "pending",
        email: "pending@example.com",
        locale: "en",
        currency: "usd",
        subtotal: 5999,
        total: 5999,
        stripeAccountId: "acct_kf",
        stripeCheckoutSessionId: "cs_ov_pending",
        createdAt: new Date("2026-12-06T14:00:00Z"),
      },
      {
        storeId: kickflip.id,
        status: "canceled",
        locale: "en",
        currency: "usd",
        subtotal: 5999,
        total: 5999,
        stripeAccountId: "acct_kf",
        stripeCheckoutSessionId: "cs_ov_canceled",
        createdAt: new Date("2026-12-05T12:00:00Z"),
      },
      {
        storeId: rayo.id,
        status: "paid",
        locale: "ar",
        currency: "aed",
        subtotal: 99900,
        total: 99900,
        stripeAccountId: "acct_rayo",
        stripeCheckoutSessionId: "cs_ov_rayo",
        paidAt: new Date("2026-12-06T10:00:00Z"),
        createdAt: new Date("2026-12-06T09:58:00Z"),
      },
    ]);

    assert.ok(paidToday && paidPrev);

    const [gripVariant] = await db
      .select({ id: variants.id })
      .from(variants)
      .where(eq(variants.sku, "KF-GRIP"))
      .limit(1);
    assert.ok(gripVariant);

    await db
      .update(variants)
      .set({ inventory: 3 })
      .where(eq(variants.id, gripVariant.id));

    await db.insert(orderItems).values({
      orderId: paidToday.id,
      storeId: kickflip.id,
      variantId: gripVariant.id,
      productName: "Grip Tape",
      variantName: "Standard",
      unitPrice: 999,
      quantity: 2,
    });

    const [draftProduct] = await db
      .insert(products)
      .values({ storeId: kickflip.id, status: "draft" })
      .returning({ id: products.id });
    assert.ok(draftProduct);
    await db.insert(variants).values({
      productId: draftProduct.id,
      storeId: kickflip.id,
      name: "Draft zero",
      price: 1000,
      inventory: 0,
    });

    const overview = await getStoreOverview(db, kickflip, { now });
    assert.equal(overview.sales30d, 6998);
    assert.equal(overview.salesPrev30d, 5000);
    assert.equal(overview.orders30d, 1);
    assert.equal(overview.pendingOrders, 1);
    assert.equal(overview.items30d, 2);
    assert.equal(overview.dailySales.length, 30);
    assert.equal(overview.dailySales.at(-1)?.date, "2026-12-06");
    assert.equal(overview.dailySales.at(-1)?.total, 6998);
    assert.equal(overview.soldOutCount, 1);
    assert.equal(overview.lowStockCount, 2);
    assert.equal(
      overview.lowStockVariants.find((v) => v.variantId === gripVariant.id)
        ?.sold30d,
      2,
    );
    assert.ok(
      overview.lowStockVariants.every((v) => v.productId !== draftProduct.id),
    );

    await db
      .update(orders)
      .set({ refundedAmount: 1000 })
      .where(eq(orders.id, paidToday.id));
    await db
      .update(orders)
      .set({ refundedAmount: 5000 })
      .where(eq(orders.id, paidPrev.id));
    const afterRefunds = await getStoreOverview(db, kickflip, { now });
    assert.equal(afterRefunds.sales30d, 5998);
    assert.equal(afterRefunds.dailySales.at(-1)?.total, 5998);
    assert.equal(afterRefunds.salesPrev30d, 0);
  });

  test("falls back to saved translations when defaultLocale has none", async () => {
    const kickflip = await getOwnerStore(db, "user_test", "kickflip");
    assert.ok(kickflip);

    const overview = await getStoreOverview(db, {
      id: kickflip.id,
      defaultLocale: "de",
      locales: ["de", "en", "es"],
    });

    assert.ok(overview.lowStockVariants.length > 0);
    assert.ok(
      overview.lowStockVariants.every(
        (variant) => variant.productName !== "Untitled product",
      ),
    );
    assert.ok(
      overview.missingTranslations.some((item) => item.missingLocale === "de"),
    );
  });
});
