import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { createServerEnv } from "@skateshop/env/server";
import { and, asc, count, eq, gt, isNull, lte } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import type { canAccountAcceptPayments } from "./stripe-account.ts";

import { listDiscountCodes } from "./discounts.ts";
import { isLocalDatabaseUrl } from "./local-database.ts";
import * as schema from "./schema/index.ts";
import {
  collections,
  discountCodes,
  giftCards,
  giftCardTransactions,
  orderItems,
  orders,
  productCollections,
  productImages,
  products,
  shippingRates,
  storePages,
  storePageTranslations,
  storePosts,
  storePostTranslations,
  stores,
  variants,
} from "./schema/index.ts";
import { demoStores } from "./seed-data.ts";
import {
  type DemoDiscountStripe,
  provisionDemoDiscounts,
  type StripePromotion,
} from "./seed-discounts.ts";
import { demoOrderDays } from "./seed-orders.ts";
import { loadDemoStripeAccount, seed } from "./seed.ts";

const client = new PGlite({ extensions: { btree_gist, pg_trgm } });
const db = drizzle(client, { schema, casing: "snake_case" });
await migrate(db, {
  migrationsFolder: new URL("../drizzle", import.meta.url).pathname,
  migrationsSchema: "skateshop",
});

after(async () => {
  await client.close();
});

const now = new Date("2026-03-15T12:00:00Z");
const dayMs = 24 * 60 * 60 * 1000;

async function countRows() {
  const tables = {
    stores,
    products,
    variants,
    productImages,
    collections,
    productCollections,
    shippingRates,
    orders,
    orderItems,
    storePosts,
    storePostTranslations,
    discountCodes,
  };
  const entries = await Promise.all(
    Object.entries(tables).map(async ([name, table]) => {
      const [row] = await db.select({ count: count() }).from(table);
      return [name, row?.count ?? 0] as const;
    }),
  );
  return Object.fromEntries(entries);
}

async function snapshotOrders() {
  return db
    .select({
      id: orders.id,
      storeId: orders.storeId,
      status: orders.status,
      total: orders.total,
      refundedAmount: orders.refundedAmount,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .orderBy(asc(orders.id));
}

describe("seed", () => {
  test("fills every feature and gives the same rows when run twice", async () => {
    await seed(db, "user_owner", { now });
    const firstCounts = await countRows();
    const firstOrders = await snapshotOrders();

    await seed(db, "user_owner", { now });
    assert.deepEqual(await countRows(), firstCounts);
    assert.deepEqual(await snapshotOrders(), firstOrders);

    const productCount = demoStores.reduce(
      (sum, store) => sum + store.products.length,
      0,
    );
    const orderCount = demoStores.reduce(
      (sum, store) => sum + store.orderCount,
      0,
    );
    assert.equal(firstCounts.stores, demoStores.length);

    const kickflipPages = await db
      .select({ kind: storePages.kind, slug: storePageTranslations.slug })
      .from(storePages)
      .innerJoin(stores, eq(stores.id, storePages.storeId))
      .innerJoin(
        storePageTranslations,
        eq(storePageTranslations.pageId, storePages.id),
      )
      .where(eq(stores.slug, "kickflip"));
    assert.deepEqual(
      kickflipPages
        .filter((page) => page.kind)
        .map((page) => `${page.kind}:${page.slug}`)
        .sort(),
      [
        "privacy:privacidad",
        "privacy:privacy",
        "refund:devoluciones",
        "refund:returns",
        "shipping:envios",
        "shipping:shipping",
        "terms:terminos",
        "terms:terms",
      ],
    );
    const kickflipPosts = await db
      .select({ publishedAt: storePosts.publishedAt })
      .from(storePosts)
      .innerJoin(stores, eq(stores.id, storePosts.storeId))
      .where(eq(stores.slug, "kickflip"));
    assert.equal(kickflipPosts.length, 4);
    assert.equal(
      kickflipPosts.filter((post) => post.publishedAt && post.publishedAt > now)
        .length,
      1,
    );
    assert.equal(firstCounts.storePostTranslations, 8);
    assert.equal(firstCounts.products, productCount);
    assert.equal(firstCounts.orders, orderCount);
    assert.ok((firstCounts.orderItems ?? 0) >= orderCount);
    assert.ok((firstCounts.shippingRates ?? 0) > 0);
    assert.equal(
      firstCounts.collections,
      demoStores.reduce((sum, store) => sum + store.collections.length, 0),
    );
    assert.equal(
      firstCounts.productCollections,
      demoStores
        .flatMap((store) => store.collections)
        .reduce((sum, collection) => sum + collection.products.length, 0),
    );

    const imageless = await db
      .select({ id: products.id })
      .from(products)
      .leftJoin(productImages, eq(productImages.productId, products.id))
      .where(isNull(productImages.id));
    assert.equal(imageless.length, 0);
  });

  test("covers each order state across the last 45 days", async () => {
    const rows = await db
      .select({
        status: orders.status,
        createdAt: orders.createdAt,
        paidAt: orders.paidAt,
        shippedAt: orders.shippedAt,
        refundedAt: orders.refundedAt,
        refundedAmount: orders.refundedAmount,
        total: orders.total,
      })
      .from(orders);

    const statuses = new Set<string>(rows.map((row) => row.status));
    for (const status of ["paid", "fulfilled", "canceled", "refunded"]) {
      assert.ok(statuses.has(status), `No ${status} order.`);
    }
    assert.ok(
      rows.some(
        (row) =>
          row.status === "fulfilled" &&
          row.refundedAmount > 0 &&
          row.refundedAmount < row.total,
      ),
      "No partly refunded order.",
    );

    const oldest = Math.min(...rows.map((row) => row.createdAt.getTime()));
    assert.ok(oldest >= now.getTime() - demoOrderDays * dayMs);
    assert.ok(
      rows.filter(
        (row) =>
          row.status !== "canceled" &&
          row.createdAt.getTime() >= now.getTime() - 30 * dayMs,
      ).length > 10,
    );
    for (const row of rows) {
      for (const date of [row.paidAt, row.shippedAt, row.refundedAt]) {
        if (date) assert.ok(date.getTime() <= now.getTime());
      }
      assert.equal(row.status === "canceled", row.paidAt === null);
      assert.equal(row.status === "refunded", row.refundedAt !== null);
    }
  });

  test("gives kickflip gift cards whose history adds up to their balance", async () => {
    await seed(db, "user_owner", { now });
    const cards = await db
      .select({
        id: giftCards.id,
        balance: giftCards.balance,
        initialAmount: giftCards.initialAmount,
        disabledAt: giftCards.disabledAt,
      })
      .from(giftCards);
    assert.equal(cards.length, 4);
    assert.deepEqual(
      cards.map((card) => card.balance).sort((a, b) => a - b),
      [0, 3500, 5000, 5000],
    );
    const history = await db.select().from(giftCardTransactions);
    for (const card of cards) {
      const sum = history
        .filter((entry) => entry.giftCardId === card.id)
        .reduce((total, entry) => total + entry.amount, 0);
      assert.equal(sum, card.balance);
    }

    const paidWithCards = await db
      .select()
      .from(orders)
      .where(gt(orders.giftCardTotal, 0));
    assert.equal(paidWithCards.length, 3);
    for (const order of paidWithCards) {
      assert.equal(order.discountTotal, 0);
      assert.equal(
        order.total,
        order.subtotal + order.shippingTotal - order.giftCardTotal,
      );
    }
  });

  test("leaves some variants low on stock", async () => {
    const [low] = await db
      .select({ count: count() })
      .from(variants)
      .where(lte(variants.inventory, 5));
    assert.ok((low?.count ?? 0) >= 4);
  });

  test("refuses stores another owner has claimed and changes nothing", async () => {
    const before = await countRows();
    await db
      .update(stores)
      .set({ ownerId: "user_owner" })
      .where(eq(stores.slug, "rayo"));
    await db.insert(schema.users).values({ id: "user_other" });
    await db
      .update(stores)
      .set({ ownerId: "user_other" })
      .where(eq(stores.slug, "rayo"));

    await assert.rejects(seed(db, "user_owner", { now }), /rayo/);
    assert.deepEqual(await countRows(), before);
  });

  test("seeds only the catalog when minimal", async () => {
    await db
      .update(stores)
      .set({ ownerId: "user_owner" })
      .where(eq(stores.slug, "rayo"));
    await seed(db, "user_owner", { now, isMinimal: true });
    const counts = await countRows();
    assert.equal(counts.orders, 0);
    assert.equal(counts.productImages, 0);
    assert.equal(counts.shippingRates, 0);
    assert.equal(counts.storePosts, 0);
    assert.equal(
      counts.products,
      demoStores
        .flatMap((store) => store.products)
        .filter((product) => !product.isShowcase).length,
    );
  });
});

describe("seed with a Stripe account", () => {
  test("links it to every demo store with the status Stripe reports", async () => {
    await seed(db, "user_owner", {
      now,
      stripeAccount: { id: "acct_seed_test", canAcceptPayments: true },
    });
    const rows = await db
      .select({
        slug: stores.slug,
        isDemo: stores.isDemo,
        stripeAccountId: stores.stripeAccountId,
        canAcceptPayments: stores.canAcceptPayments,
      })
      .from(stores)
      .orderBy(asc(stores.slug));
    assert.deepEqual(rows, [
      {
        slug: "kickflip",
        isDemo: true,
        stripeAccountId: "acct_seed_test",
        canAcceptPayments: true,
      },
      {
        slug: "rayo",
        isDemo: true,
        stripeAccountId: "acct_seed_test",
        canAcceptPayments: true,
      },
    ]);
  });

  test("keeps checkout off while the account can't take payments", async () => {
    await seed(db, "user_owner", {
      now,
      stripeAccount: { id: "acct_seed_test", canAcceptPayments: false },
    });
    const rows = await db
      .select({ canAcceptPayments: stores.canAcceptPayments })
      .from(stores);
    assert.deepEqual(
      rows.map((row) => row.canAcceptPayments),
      [false, false],
    );
  });

  test("leaves the demo stores without an account when there is none", async () => {
    await seed(db, "user_owner", { now });
    const rows = await db
      .select({
        isDemo: stores.isDemo,
        stripeAccountId: stores.stripeAccountId,
        canAcceptPayments: stores.canAcceptPayments,
      })
      .from(stores);
    assert.deepEqual(rows, [
      { isDemo: true, stripeAccountId: null, canAcceptPayments: false },
      { isDemo: true, stripeAccountId: null, canAcceptPayments: false },
    ]);
    const [codes] = await db.select({ count: count() }).from(discountCodes);
    assert.equal(codes?.count, 0);
  });
});

function createFakeStripe(promotions: (StripePromotion & { code: string })[]) {
  const calls = { created: [] as string[], deactivated: [] as string[] };
  const stripe: DemoDiscountStripe = {
    async findPromotions(_accountId, code) {
      return promotions.filter((promotion) => promotion.code === code);
    },
    async deactivate(_accountId, promotionId) {
      calls.deactivated.push(promotionId);
      const promotion = promotions.find((item) => item.id === promotionId);
      if (promotion) promotion.isActive = false;
    },
    async create(accountId, discountId, terms, isActive) {
      const id = `promo_${promotions.length}`;
      calls.created.push(terms.code);
      promotions.push({
        id,
        code: terms.code,
        isActive,
        couponId: `coupon_${promotions.length}`,
        discountCodeId: discountId,
        kind: terms.kind,
        value: terms.percentOff ?? terms.amountOff,
        currency: terms.kind === "amount" ? terms.currency : null,
        minimumAmount: terms.minimumAmount,
        maxRedemptions: null,
        expiresAt: isActive ? terms.expiresAt : null,
      });
      return {
        stripeAccountId: accountId,
        stripeCouponId: `coupon_${promotions.length - 1}`,
        stripePromotionCodeId: id,
      };
    },
  };
  return { stripe, calls, promotions };
}

const kickflip = { slug: "kickflip", currency: "usd" };

describe("seed with demo discount codes", () => {
  test("gives kickflip a code in each state, with uses on its orders", async () => {
    const { stripe } = createFakeStripe([]);
    const { provisioned } = await provisionDemoDiscounts(
      stripe,
      "acct_seed_test",
      kickflip,
      now,
    );
    const options = {
      now,
      stripeAccount: { id: "acct_seed_test", canAcceptPayments: true },
      discounts: provisioned,
    };
    const [seeded] = await seed(db, "user_owner", options);
    assert.deepEqual(seeded?.discountCodes, [
      "WELCOME10",
      "SKATE15",
      "HOLIDAY20",
      "LAUNCH25",
      "SPRING30",
    ]);

    const [store] = await db
      .select({ id: stores.id })
      .from(stores)
      .where(eq(stores.slug, "kickflip"));
    const codes = await listDiscountCodes(db, store!.id);
    const byCode = Object.fromEntries(codes.map((code) => [code.code, code]));

    assert.equal(byCode.WELCOME10?.kind, "percent");
    assert.equal(byCode.WELCOME10?.expiresAt, null);
    assert.equal(byCode.WELCOME10?.uses, 6);
    assert.equal(byCode.SKATE15?.kind, "amount");
    assert.equal(byCode.SKATE15?.amountOff, 1500);
    assert.equal(byCode.SKATE15?.minimumAmount, 10_000);
    assert.ok(byCode.SKATE15.expiresAt! > now);
    assert.ok(byCode.HOLIDAY20!.expiresAt! < now);
    assert.equal(byCode.LAUNCH25?.uses, byCode.LAUNCH25?.maxRedemptions);
    assert.ok(byCode.SPRING30!.endedAt! < now);
    assert.equal(byCode.SPRING30?.uses, 1);
    assert.ok(codes.every((code) => code.createdAt < now));

    const discounted = await db
      .select({
        subtotal: orders.subtotal,
        discountTotal: orders.discountTotal,
        shippingTotal: orders.shippingTotal,
        total: orders.total,
        createdAt: orders.createdAt,
        discountCodeId: orders.discountCodeId,
        minimumAmount: discountCodes.minimumAmount,
        codeCreatedAt: discountCodes.createdAt,
        expiresAt: discountCodes.expiresAt,
        endedAt: discountCodes.endedAt,
      })
      .from(orders)
      .innerJoin(
        discountCodes,
        and(
          eq(discountCodes.id, orders.discountCodeId),
          eq(discountCodes.storeId, orders.storeId),
        ),
      );
    assert.equal(discounted.length, 6 + 2 + 3 + 5 + 1);
    for (const order of discounted) {
      assert.ok(order.discountTotal > 0);
      assert.equal(
        order.total,
        order.subtotal - order.discountTotal + order.shippingTotal,
      );
      assert.ok(order.subtotal >= (order.minimumAmount ?? 0));
      assert.ok(order.createdAt >= order.codeCreatedAt);
      assert.ok(!order.expiresAt || order.createdAt < order.expiresAt);
      assert.ok(!order.endedAt || order.createdAt < order.endedAt);
    }

    const firstCounts = await countRows();
    const firstOrders = await snapshotOrders();
    await seed(db, "user_owner", options);
    assert.deepEqual(await countRows(), firstCounts);
    assert.deepEqual(await snapshotOrders(), firstOrders);
  });

  test("reuses the Stripe codes an earlier seed made while their terms fit", async () => {
    const { stripe, calls } = createFakeStripe([]);
    await provisionDemoDiscounts(stripe, "acct_seed_test", kickflip, now);
    assert.equal(calls.created.length, 5);

    const later = new Date(now.getTime() + 2 * dayMs);
    const { provisioned } = await provisionDemoDiscounts(
      stripe,
      "acct_seed_test",
      kickflip,
      later,
    );
    assert.equal(calls.created.length, 5);
    assert.deepEqual(calls.deactivated, []);
    assert.equal(provisioned.size, 5);

    const muchLater = new Date(now.getTime() + 25 * dayMs);
    await provisionDemoDiscounts(stripe, "acct_seed_test", kickflip, muchLater);
    assert.deepEqual(calls.created.slice(5), ["SKATE15"]);
    assert.equal(calls.deactivated.length, 1);
  });

  test("leaves live codes someone else made on the account alone", async () => {
    const { stripe, calls } = createFakeStripe([
      {
        id: "promo_theirs",
        code: "WELCOME10",
        isActive: true,
        couponId: "coupon_theirs",
        discountCodeId: null,
        kind: "percent",
        value: 50,
        currency: null,
        minimumAmount: null,
        maxRedemptions: null,
        expiresAt: null,
      },
      {
        id: "promo_their_holiday",
        code: "HOLIDAY20",
        isActive: true,
        couponId: "coupon_their_holiday",
        discountCodeId: null,
        kind: "percent",
        value: 20,
        currency: null,
        minimumAmount: null,
        maxRedemptions: null,
        expiresAt: null,
      },
    ]);
    const { provisioned, skipped } = await provisionDemoDiscounts(
      stripe,
      "acct_seed_test",
      kickflip,
      now,
    );
    assert.deepEqual(skipped, ["WELCOME10"]);
    assert.equal(provisioned.size, 4);
    assert.deepEqual(calls.deactivated, []);
    assert.ok(calls.created.includes("HOLIDAY20"));
  });
});

describe("seed with a Stripe account another store uses", () => {
  test("refuses it and changes nothing", async () => {
    await db.insert(stores).values({
      slug: "other-shop",
      name: "Other Shop",
      ownerId: "user_other",
      stripeAccountId: "acct_taken",
    });
    const before = await countRows();
    await assert.rejects(
      seed(db, "user_owner", {
        now,
        stripeAccount: { id: "acct_taken", canAcceptPayments: true },
      }),
      /other-shop/,
    );
    assert.deepEqual(await countRows(), before);
  });

  test("keeps a Stripe account to one store outside the demo", async () => {
    await assert.rejects(
      db.insert(stores).values({
        slug: "copy-shop",
        name: "Copy Shop",
        ownerId: "user_other",
        stripeAccountId: "acct_taken",
      }),
    );
  });
});

describe("loadDemoStripeAccount", () => {
  const activeAccount = {
    closed: false,
    configuration: {
      merchant: { capabilities: { card_payments: { status: "active" } } },
    },
  } as Parameters<typeof canAccountAcceptPayments>[0];
  const calls: string[][] = [];
  async function retrieve(accountId: string, secretKey: string) {
    calls.push([accountId, secretKey]);
    return activeAccount;
  }

  function demoEnv(accountId?: string, secretKey?: string) {
    calls.length = 0;
    return createServerEnv({
      STRIPE_DEMO_ACCOUNT_ID: accountId,
      STRIPE_SECRET_KEY: secretKey,
    });
  }

  test("says why there are no payments when the account is unset", async () => {
    const result = await loadDemoStripeAccount(
      retrieve,
      demoEnv(undefined, "sk_test_123"),
    );
    assert.equal(result.account, undefined);
    assert.match(result.note ?? "", /STRIPE_DEMO_ACCOUNT_ID is not set/);
    assert.equal(calls.length, 0);

    const empty = demoEnv("", "sk_test_123");
    assert.equal(
      (await loadDemoStripeAccount(retrieve, empty)).account,
      undefined,
    );
  });

  test("rejects a value that isn't an account ID", () => {
    assert.throws(() => demoEnv("cus_123", "sk_test_123"), /acct_/);
  });

  test("reads the account status from Stripe in test mode", async () => {
    const env = demoEnv("acct_demo", "sk_test_123");
    assert.deepEqual(await loadDemoStripeAccount(retrieve, env), {
      account: { id: "acct_demo", canAcceptPayments: true },
      note: undefined,
    });
    assert.deepEqual(calls, [["acct_demo", "sk_test_123"]]);
  });

  test("reports an account that can't take payments yet", async () => {
    const result = await loadDemoStripeAccount(
      async () => ({ closed: false, configuration: {} }),
      demoEnv("acct_demo", "sk_test_123"),
    );
    assert.deepEqual(result.account, {
      id: "acct_demo",
      canAcceptPayments: false,
    });
    assert.match(result.note ?? "", /can't take card payments yet/);
  });

  test("skips the account with live keys", async () => {
    const result = await loadDemoStripeAccount(
      retrieve,
      demoEnv("acct_demo", "sk_live_123"),
    );
    assert.equal(result.account, undefined);
    assert.match(result.note ?? "", /live key/);
    assert.equal(calls.length, 0);
  });

  test("fails without a secret key or when Stripe can't find the account", async () => {
    await assert.rejects(
      loadDemoStripeAccount(retrieve, demoEnv("acct_demo", undefined)),
      /STRIPE_SECRET_KEY/,
    );

    await assert.rejects(
      loadDemoStripeAccount(
        async () => {
          throw new Error("No such account: 'acct_missing'");
        },
        demoEnv("acct_missing", "sk_test_123"),
      ),
      /acct_missing \(No such account/,
    );
  });
});

describe("isLocalDatabaseUrl", () => {
  test("accepts this machine and rejects other hosts", () => {
    for (const url of [
      "postgres://user:pass@localhost:5432/db",
      "postgresql://127.0.0.1/db",
      "postgres://[::1]:5432/db",
      "postgres://db.localhost/db",
      "postgres:///db?host=/var/run/postgresql",
    ]) {
      assert.equal(isLocalDatabaseUrl(url, "db.example.com"), true, url);
    }
    for (const url of [
      "postgres://user:pass@ep-cool-name.us-east-2.aws.neon.tech/db",
      "postgres://10.0.0.5/db",
      "postgres://localhost.evil.com/db",
      "postgres://localhost/db?host=db.example.com",
      "not a url",
    ]) {
      assert.equal(isLocalDatabaseUrl(url, undefined), false, url);
    }
    assert.equal(isLocalDatabaseUrl("postgres:///db", undefined), true);
    assert.equal(
      isLocalDatabaseUrl(
        "postgres://localhost/db?host=localhost&host=db.example.com",
        undefined,
      ),
      false,
    );
    assert.equal(isLocalDatabaseUrl("postgres:///db", "/tmp"), true);
    assert.equal(isLocalDatabaseUrl("postgres:///db", "db.example.com"), false);
  });
});
