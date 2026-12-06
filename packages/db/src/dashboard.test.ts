import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import {
  claimStripeAccount,
  countOwnerStores,
  createStore,
  getOwnerStore,
  getStoreSidebarCounts,
  listOwnerStores,
  maxStoresPerOwner,
  setCanAcceptPayments,
} from "./dashboard.ts";
import { orders, products, stores } from "./schema/index.ts";
import { createTestDb } from "./testing.ts";
import { ensureUser } from "./users.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

describe("owner stores", () => {
  test("lists only the stores a user owns", async () => {
    await ensureUser(db, "user_other");
    await db.insert(stores).values({
      slug: "other-shop",
      name: "Other Shop",
      ownerId: "user_other",
    });

    const slugs = (await listOwnerStores(db, "user_test")).map(
      (store) => store.slug,
    );
    assert.deepEqual(slugs, ["kickflip", "rayo"]);
  });

  test("won't load another owner's store", async () => {
    assert.ok(await getOwnerStore(db, "user_test", "kickflip"));
    assert.equal(await getOwnerStore(db, "user_other", "kickflip"), undefined);
  });
});

describe("claimStripeAccount", () => {
  test("keeps the first account linked to a store", async () => {
    const store = await getOwnerStore(db, "user_test", "kickflip");
    assert.ok(store);

    assert.equal(
      await claimStripeAccount(db, store.id, "acct_first"),
      "acct_first",
    );
    assert.equal(
      await claimStripeAccount(db, store.id, "acct_second"),
      "acct_first",
    );
  });
});

describe("setCanAcceptPayments", () => {
  test("updates only the store linked to the account", async () => {
    const kickflip = await getOwnerStore(db, "user_test", "kickflip");
    assert.equal(kickflip?.stripeAccountId, "acct_first");

    await setCanAcceptPayments(db, "acct_first", true);

    const rows = await db
      .select({
        slug: stores.slug,
        canAcceptPayments: stores.canAcceptPayments,
      })
      .from(stores)
      .where(eq(stores.canAcceptPayments, true));
    assert.deepEqual(rows, [{ slug: "kickflip", canAcceptPayments: true }]);
  });
});

describe("replacing a closed account", () => {
  test("swaps in the new account only for the closed one it names", async () => {
    const store = await getOwnerStore(db, "user_test", "kickflip");
    assert.ok(store?.stripeAccountId);
    const closed = store.stripeAccountId;
    await setCanAcceptPayments(db, closed, true);

    assert.equal(
      await claimStripeAccount(db, store.id, "acct_stale", "acct_not_linked"),
      closed,
    );
    assert.equal(
      await claimStripeAccount(db, store.id, "acct_new", closed),
      "acct_new",
    );
    assert.equal(
      await claimStripeAccount(db, store.id, "acct_again", closed),
      "acct_new",
    );

    const replaced = await getOwnerStore(db, "user_test", "kickflip");
    assert.equal(replaced?.canAcceptPayments, false);
  });
});

describe("createStore", () => {
  const newStore = {
    name: "Ollie Supply",
    slug: "ollie",
    country: "ca",
    currency: "cad",
    locales: ["en", "es"],
    defaultLocale: "en",
  };

  test("creates the store and the owner's user row", async () => {
    const result = await createStore(db, {
      ...newStore,
      ownerId: "user_new_owner",
    });
    assert.deepEqual(result, { slug: "ollie" });

    const store = await getOwnerStore(db, "user_new_owner", "ollie");
    assert.equal(store?.name, "Ollie Supply");
    assert.equal(store?.currency, "cad");
    assert.equal(store?.canAcceptPayments, false);
  });

  test("refuses a slug another store has", async () => {
    const result = await createStore(db, {
      ...newStore,
      name: "Another Ollie",
      ownerId: "user_other_owner",
    });
    assert.deepEqual(result, { error: "slug-taken" });
    assert.equal(
      await getOwnerStore(db, "user_other_owner", "ollie"),
      undefined,
    );
  });

  test("stops an owner at the store limit", async () => {
    const ownerId = "user_busy_owner";
    for (let index = 0; index < maxStoresPerOwner; index++) {
      const result = await createStore(db, {
        ...newStore,
        slug: `busy-${index}`,
        ownerId,
      });
      assert.deepEqual(result, { slug: `busy-${index}` });
    }

    const result = await createStore(db, {
      ...newStore,
      slug: "busy-extra",
      ownerId,
    });
    assert.deepEqual(result, { error: "store-limit" });
    assert.equal(await countOwnerStores(db, ownerId), maxStoresPerOwner);
  });
});

describe("getStoreSidebarCounts", () => {
  test("counts products, active products and paid orders scoped to one store", async () => {
    const kickflip = await getOwnerStore(db, "user_test", "kickflip");
    const rayo = await getOwnerStore(db, "user_test", "rayo");
    assert.ok(kickflip);
    assert.ok(rayo);

    await db.insert(products).values({ storeId: kickflip.id, status: "draft" });
    await db.insert(orders).values([
      {
        storeId: kickflip.id,
        status: "pending",
        locale: "en",
        currency: "usd",
        subtotal: 5999,
        total: 5999,
        stripeAccountId: "acct_kickflip",
        stripeCheckoutSessionId: "cs_sidebar_1",
      },
      {
        storeId: kickflip.id,
        status: "paid",
        locale: "en",
        currency: "usd",
        subtotal: 3499,
        total: 3499,
        stripeAccountId: "acct_kickflip",
        stripeCheckoutSessionId: "cs_sidebar_2",
      },
      {
        storeId: rayo.id,
        status: "pending",
        locale: "ar",
        currency: "aed",
        subtotal: 22900,
        total: 22900,
        stripeAccountId: "acct_rayo",
        stripeCheckoutSessionId: "cs_sidebar_3",
      },
    ]);

    const kickflipCounts = await getStoreSidebarCounts(db, kickflip.id);
    assert.equal(kickflipCounts.productCount, 5);
    assert.equal(kickflipCounts.activeProductCount, 4);
    assert.equal(kickflipCounts.paidOrderCount, 1);

    const rayoCounts = await getStoreSidebarCounts(db, rayo.id);
    assert.equal(rayoCounts.productCount, 2);
    assert.equal(rayoCounts.activeProductCount, 2);
    assert.equal(rayoCounts.paidOrderCount, 0);
  });
});
