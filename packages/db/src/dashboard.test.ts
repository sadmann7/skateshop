import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import { getOwnerProduct } from "./catalog.ts";
import { getCheckoutStore } from "./checkout.ts";
import {
  archiveStore,
  claimStripeAccount,
  countOwnerStores,
  createStore,
  getMemberStore,
  getMemberStoresActivity,
  getStoreSidebarCounts,
  listMemberStores,
  listMissingStoreTranslations,
  maxStoresPerOwner,
  removeStoreLogo,
  setCanAcceptPayments,
  setStoreLogo,
  updateStorePreferences,
  updateStoreSettings,
  updateStoreStyle,
} from "./dashboard.ts";
import { getStoreOverview } from "./overview.ts";
import {
  orders,
  products,
  productTranslations,
  shippingRates,
  stores,
  variants,
  variantTranslations,
} from "./schema/index.ts";
import { saveStoreSections } from "./sections.ts";
import {
  addShippingRate,
  listShippingRates,
  listShippingRateTranslations,
} from "./shipping.ts";
import { createTestDb } from "./testing.ts";
import { ensureUser } from "./users.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

async function getOwnerProductOfVariant(variantId: string, locale: string) {
  const [variant] = await db
    .select({ productId: variants.productId, storeId: variants.storeId })
    .from(variants)
    .where(eq(variants.id, variantId));
  assert.ok(variant);
  const product = await getOwnerProduct(
    db,
    variant.storeId,
    variant.productId,
    locale,
  );
  return product?.variants.find((item) => item.id === variantId);
}

function activityOrder(
  storeId: string,
  key: string,
  status: "paid" | "fulfilled" | "pending",
  paidAt: Date,
  total: number,
  refundedAmount = 0,
) {
  return {
    storeId,
    status,
    locale: "en",
    currency: "usd",
    subtotal: total,
    total,
    refundedAmount,
    stripeAccountId: "acct_activity",
    stripeCheckoutSessionId: `cs_activity_${key}`,
    paidAt: status === "pending" ? null : paidAt,
    createdAt: paidAt,
  };
}

describe("owner stores", () => {
  test("lists only the stores a user owns", async () => {
    await ensureUser(db, "user_other");
    await db.insert(stores).values({
      slug: "other-shop",
      name: "Other Shop",
      ownerId: "user_other",
    });

    const slugs = (await listMemberStores(db, "user_test")).map(
      (store) => store.slug,
    );
    assert.deepEqual(slugs, ["kickflip", "rayo"]);
  });

  test("sums each owned store's 30-day net sales by day, its orders waiting to ship and its live products", async () => {
    await ensureUser(db, "user_activity");
    const [storeOne, storeTwo, archived] = await db
      .insert(stores)
      .values([
        {
          slug: "activity-one",
          name: "Activity One",
          ownerId: "user_activity",
        },
        {
          slug: "activity-two",
          name: "Activity Two",
          ownerId: "user_activity",
        },
        {
          slug: "activity-gone",
          name: "Activity Gone",
          ownerId: "user_activity",
          archivedAt: new Date("2026-12-01T00:00:00Z"),
        },
      ])
      .returning({ id: stores.id });
    const [other] = await db
      .select({ id: stores.id })
      .from(stores)
      .where(eq(stores.slug, "other-shop"));
    assert.ok(storeOne && storeTwo && archived && other);
    const now = new Date("2026-12-06T15:00:00Z");
    await db
      .insert(orders)
      .values([
        activityOrder(
          storeOne.id,
          "1",
          "paid",
          new Date("2026-12-06T10:00:00Z"),
          5000,
        ),
        activityOrder(
          storeOne.id,
          "2",
          "fulfilled",
          new Date("2026-12-06T11:00:00Z"),
          3000,
          1000,
        ),
        activityOrder(
          storeOne.id,
          "3",
          "fulfilled",
          new Date("2026-11-07T00:00:00Z"),
          2000,
        ),
        activityOrder(
          storeOne.id,
          "4",
          "fulfilled",
          new Date("2026-11-06T23:59:00Z"),
          9000,
        ),
        activityOrder(
          storeOne.id,
          "5",
          "pending",
          new Date("2026-12-06T12:00:00Z"),
          7000,
        ),
        activityOrder(
          other.id,
          "6",
          "paid",
          new Date("2026-12-06T10:00:00Z"),
          4000,
        ),
        activityOrder(
          archived.id,
          "7",
          "paid",
          new Date("2026-12-06T10:00:00Z"),
          4000,
        ),
      ]);
    await db.insert(products).values([
      { storeId: storeTwo.id, status: "active" },
      { storeId: storeTwo.id, status: "active" },
      { storeId: storeTwo.id, status: "draft" },
      { storeId: storeTwo.id, status: "archived" },
      { storeId: archived.id, status: "active" },
      { storeId: other.id, status: "active" },
    ]);

    const activity = await getMemberStoresActivity(db, "user_activity", {
      now,
    });
    const activityOne = activity.get(storeOne.id);
    assert.ok(activityOne);
    assert.equal(activityOne.daily.length, 30);
    assert.equal(activityOne.daily[0], 2000);
    assert.equal(activityOne.daily.at(-1), 7000);
    assert.equal(activityOne.sales, 9000);
    assert.equal(activityOne.toShip, 1);
    assert.equal(activityOne.liveProducts, 0);
    assert.deepEqual(activity.get(storeTwo.id), {
      sales: 0,
      daily: Array.from({ length: 30 }, () => 0),
      toShip: 0,
      liveProducts: 2,
    });
    assert.equal(activity.has(other.id), false);
    assert.equal(activity.has(archived.id), false);
  });

  test("agrees with the overview's net sales in the owner's time zone", async () => {
    await ensureUser(db, "user_zone");
    const [store] = await db
      .insert(stores)
      .values({
        slug: "activity-zone",
        name: "Activity Zone",
        ownerId: "user_zone",
      })
      .returning();
    assert.ok(store);
    const now = new Date("2026-12-06T15:00:00Z");
    await db
      .insert(orders)
      .values([
        activityOrder(store.id, "zone-1", "paid", now, 1000),
        activityOrder(
          store.id,
          "zone-2",
          "paid",
          new Date("2026-11-06T20:00:00Z"),
          200,
        ),
        activityOrder(
          store.id,
          "zone-3",
          "paid",
          new Date("2026-11-07T02:00:00Z"),
          30,
        ),
      ]);

    for (const [timeZone, sales] of [
      ["UTC", 1030],
      ["Asia/Dhaka", 1230],
      ["America/Los_Angeles", 1000],
    ] as const) {
      const activity = await getMemberStoresActivity(db, "user_zone", {
        now,
        timeZone,
      });
      const overview = await getStoreOverview(db, store, { now, timeZone });
      assert.equal(activity.get(store.id)?.sales, sales, timeZone);
      assert.equal(overview.sales, sales, timeZone);
    }
  });

  test("won't load another owner's store", async () => {
    assert.ok(await getMemberStore(db, "user_test", "kickflip"));
    assert.equal(await getMemberStore(db, "user_other", "kickflip"), undefined);
  });
});

describe("claimStripeAccount", () => {
  test("keeps the first account linked to a store", async () => {
    const store = await getMemberStore(db, "user_test", "kickflip");
    assert.ok(store);

    assert.equal(
      await claimStripeAccount(db, store, "acct_first"),
      "acct_first",
    );
    assert.equal(
      await claimStripeAccount(db, store, "acct_second"),
      "acct_first",
    );
  });
});

describe("claimStripeAccount after a region change", () => {
  test("won't link an account created for the store's old region", async (t) => {
    const store = await getMemberStore(db, "user_test", "rayo");
    assert.ok(store);
    t.after(async () => {
      await db
        .update(stores)
        .set({
          stripeAccountId: store.stripeAccountId,
          country: store.country,
          currency: store.currency,
        })
        .where(eq(stores.id, store.id));
    });
    const [newer] = await db
      .update(stores)
      .set({ stripeAccountId: null, country: "de", currency: "eur" })
      .where(eq(stores.id, store.id))
      .returning();
    assert.ok(newer);

    assert.equal(await claimStripeAccount(db, store, "acct_old_region"), null);
    assert.equal(
      await claimStripeAccount(db, newer, "acct_new_region"),
      "acct_new_region",
    );
  });
});

describe("setCanAcceptPayments", () => {
  test("updates only the store linked to the account", async () => {
    const kickflip = await getMemberStore(db, "user_test", "kickflip");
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

  test("returns the store linked to the account, even when unchanged", async () => {
    const store = await getMemberStore(db, "user_test", "kickflip");
    assert.ok(store?.stripeAccountId);

    for (const canAcceptPayments of [true, true]) {
      assert.deepEqual(
        await setCanAcceptPayments(
          db,
          store.stripeAccountId,
          canAcceptPayments,
        ),
        [{ id: store.id }],
      );
    }
    assert.deepEqual(await setCanAcceptPayments(db, "acct_unknown", true), []);
  });
});

describe("replacing a closed account", () => {
  test("swaps in the new account only for the closed one it names", async () => {
    const store = await getMemberStore(db, "user_test", "kickflip");
    assert.ok(store?.stripeAccountId);
    const closed = store.stripeAccountId;
    await setCanAcceptPayments(db, closed, true);

    assert.equal(
      await claimStripeAccount(db, store, "acct_stale", "acct_not_linked"),
      closed,
    );
    assert.equal(
      await claimStripeAccount(db, store, "acct_new", closed),
      "acct_new",
    );
    assert.equal(
      await claimStripeAccount(db, store, "acct_again", closed),
      "acct_new",
    );

    const replaced = await getMemberStore(db, "user_test", "kickflip");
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

    const store = await getMemberStore(db, "user_new_owner", "ollie");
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
      await getMemberStore(db, "user_other_owner", "ollie"),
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

describe("store tax", () => {
  test("turns tax on for the owner's store and checkout sees it", async () => {
    const store = await getMemberStore(db, "user_test", "rayo");
    assert.ok(store);
    assert.equal(store.isTaxEnabled, false);
    const settings = {
      name: store.name,
      description: store.description,
      locales: store.locales,
      defaultLocale: store.defaultLocale,
    };

    const updated = await updateStoreSettings(db, store.id, {
      ...settings,
      tax: { isTaxEnabled: true, taxCode: "txcd_30071000" },
    });
    assert.equal(updated.error, undefined);

    const checkoutStore = await getCheckoutStore(db, store.id);
    assert.equal(checkoutStore?.isTaxEnabled, true);
    assert.equal(checkoutStore?.taxCode, "txcd_30071000");

    await updateStoreSettings(db, store.id, {
      ...settings,
      tax: { isTaxEnabled: false, taxCode: "txcd_30071000" },
    });
    assert.equal((await getCheckoutStore(db, store.id))?.isTaxEnabled, false);
  });
});

describe("store appearance", () => {
  test("new stores start on the plain style that follows the buyer's color mode", async () => {
    const store = await getMemberStore(db, "user_test", "kickflip");
    assert.ok(store);
    assert.equal(store.style, "plain");
    assert.equal(store.colorMode, "system");
    assert.equal(store.accentStrength, null);
    assert.equal(store.headingFont, null);
    assert.equal(store.bodyFont, null);
  });

  test("saves a style with its overrides and clears them again", async () => {
    const store = await getMemberStore(db, "user_test", "kickflip");
    assert.ok(store);

    assert.equal(
      await updateStoreStyle(db, store.id, {
        accentColor: "#1C1917",
        baseColor: "stone",
        style: "workshop",
        colorMode: "dark",
        accentStrength: "standard",
        headingFont: "instrument_serif",
        bodyFont: "newsreader",
      }),
      true,
    );
    const styled = await getMemberStore(db, "user_test", "kickflip");
    assert.equal(styled?.baseColor, "stone");
    assert.equal(styled?.style, "workshop");
    assert.equal(styled?.colorMode, "dark");
    assert.equal(styled?.accentStrength, "standard");
    assert.equal(styled?.headingFont, "instrument_serif");
    assert.equal(styled?.bodyFont, "newsreader");

    await updateStoreStyle(db, store.id, {
      accentColor: store.accentColor,
      baseColor: null,
      style: "plain",
      colorMode: "system",
      accentStrength: null,
      headingFont: null,
      bodyFont: null,
    });
    const reset = await getMemberStore(db, "user_test", "kickflip");
    assert.equal(reset?.baseColor, null);
    assert.equal(reset?.style, "plain");
    assert.equal(reset?.headingFont, null);
  });

  test("replaces and removes logo and cover images while returning previous keys", async () => {
    const store = await getMemberStore(db, "user_test", "kickflip");
    assert.ok(store);

    assert.deepEqual(
      await setStoreLogo(db, store.id, {
        key: "logo-1",
        url: "https://app.ufs.sh/f/logo-1",
      }),
      { previousKey: null },
    );
    assert.deepEqual(
      await setStoreLogo(db, store.id, {
        key: "logo-2",
        url: "https://app.ufs.sh/f/logo-2",
      }),
      { previousKey: "logo-1" },
    );
    assert.equal(await removeStoreLogo(db, store.id), "logo-2");

    const cover = {
      id: "cover",
      kind: "cover",
      settings: {
        background: "photo",
        imageKey: "cover-1",
        imageUrl: "https://app.ufs.sh/f/cover-1",
      },
      translations: {
        en: { heading: "Wax, rails, repeat.", body: "Pressed in Ohio." },
      },
    };
    const saved = await saveStoreSections(db, store.id, [cover]);
    assert.deepEqual(saved?.removedImageKeys, []);
    const replaced = await saveStoreSections(db, store.id, [
      {
        ...cover,
        settings: {
          background: "photo",
          imageKey: "cover-2",
          imageUrl: "https://app.ufs.sh/f/cover-2",
        },
      },
    ]);
    assert.deepEqual(replaced?.removedImageKeys, ["cover-1"]);
    const removed = await saveStoreSections(db, store.id, [
      { ...cover, settings: { background: "accent" } },
    ]);
    assert.deepEqual(removed?.removedImageKeys, ["cover-2"]);

    const cleared = await getMemberStore(db, "user_test", "kickflip");
    assert.equal(cleared?.logo, null);
    assert.equal(cleared?.logoKey, null);
    assert.deepEqual(cleared?.coverHeadline, { en: "Wax, rails, repeat." });
    assert.deepEqual(cleared?.coverTagline, { en: "Pressed in Ohio." });
    assert.equal(cleared?.coverImage, null);
    assert.equal(cleared?.coverImageKey, null);
  });

  test("refuses branding writes on an archived store", async () => {
    await ensureUser(db, "user_archived_brand");
    const [store] = await db
      .insert(stores)
      .values({
        slug: "archived-brand",
        name: "Archived Brand",
        ownerId: "user_archived_brand",
      })
      .returning({ id: stores.id });
    assert.ok(store);
    assert.equal(await archiveStore(db, store.id, "user_archived_brand"), true);

    assert.equal(
      await saveStoreSections(db, store.id, [
        {
          id: "cover",
          kind: "cover",
          settings: { background: "accent" },
          translations: { en: { heading: "Archived" } },
        },
      ]),
      null,
    );
    assert.equal(
      await setStoreLogo(db, store.id, { key: "logo-key", url: "https://x" }),
      null,
    );
    assert.equal(await removeStoreLogo(db, store.id), null);
  });
});

describe("getStoreSidebarCounts", () => {
  test("counts products, active products and paid orders scoped to one store", async () => {
    const kickflip = await getMemberStore(db, "user_test", "kickflip");
    const rayo = await getMemberStore(db, "user_test", "rayo");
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

describe("updateStorePreferences", () => {
  test("changes only the preferences it is given", async () => {
    const rayo = await getMemberStore(db, "user_test", "rayo");
    assert.ok(rayo);

    const emails = await updateStorePreferences(db, rayo.id, {
      emailAlerts: { hasAbandonedCartReminders: true, lowStockThreshold: 3 },
    });
    assert.equal(emails.store?.hasAbandonedCartReminders, true);
    assert.equal(emails.store?.lowStockThreshold, 3);
    assert.equal(emails.store?.lineQuantityLimit, rayo.lineQuantityLimit);
    assert.equal(emails.store?.name, rayo.name);

    const limit = await updateStorePreferences(db, rayo.id, {
      lineQuantityLimit: 4,
    });
    assert.equal(limit.store?.lineQuantityLimit, 4);
    assert.equal(limit.store?.lowStockThreshold, 3);

    await updateStorePreferences(db, rayo.id, {
      emailAlerts: {
        hasAbandonedCartReminders: rayo.hasAbandonedCartReminders,
        lowStockThreshold: rayo.lowStockThreshold,
      },
      lineQuantityLimit: rayo.lineQuantityLimit,
    });
  });
});

describe("updateStoreSettings", () => {
  test("keeps each variant name in its language when the default language changes", async () => {
    const kickflip = await getMemberStore(db, "user_test", "kickflip");
    assert.ok(kickflip);
    const [deck] = await db
      .select({ id: variants.id, name: variants.name })
      .from(variants)
      .where(eq(variants.storeId, kickflip.id))
      .limit(1);
    assert.ok(deck);
    await db.insert(variantTranslations).values({
      variantId: deck.id,
      storeId: kickflip.id,
      locale: "es",
      name: "Rojo",
    });
    const settings = {
      name: kickflip.name,
      description: kickflip.description,
      locales: ["en", "es"],
    };

    await updateStoreSettings(db, kickflip.id, {
      ...settings,
      defaultLocale: "es",
    });
    const product = await getOwnerProductOfVariant(deck.id, "es");
    assert.equal(product?.name, "Rojo");
    assert.deepEqual(product?.translations, [
      { locale: "en", name: deck.name },
    ]);

    await updateStoreSettings(db, kickflip.id, {
      ...settings,
      defaultLocale: "en",
    });
    const restored = await getOwnerProductOfVariant(deck.id, "en");
    assert.equal(restored?.name, deck.name);
    assert.deepEqual(restored?.translations, [{ locale: "es", name: "Rojo" }]);
    await db
      .delete(variantTranslations)
      .where(eq(variantTranslations.variantId, deck.id));
  });

  test("keeps each shipping rate name in its language when the default language changes", async () => {
    const kickflip = await getMemberStore(db, "user_test", "kickflip");
    assert.ok(kickflip);
    await addShippingRate(db, kickflip.id, {
      name: "Standard",
      amount: 599,
      translations: { es: "Estándar" },
    });
    const names = async (locale: string) =>
      Object.fromEntries(
        (await listShippingRates(db, kickflip.id, locale)).map((rate) => [
          rate.amount,
          rate.name,
        ]),
      );
    const settings = {
      name: kickflip.name,
      description: kickflip.description,
      locales: ["en", "es"],
    };

    await updateStoreSettings(db, kickflip.id, {
      ...settings,
      defaultLocale: "es",
    });
    assert.equal((await names("fr"))[599], "Estándar");
    assert.equal((await names("en"))[599], "Standard");
    assert.deepEqual(
      (await listShippingRateTranslations(db, kickflip.id)).map((row) => [
        row.locale,
        row.name,
      ]),
      [["en", "Standard"]],
    );

    await updateStoreSettings(db, kickflip.id, {
      ...settings,
      defaultLocale: "en",
    });
    assert.equal((await names("fr"))[599], "Standard");
    assert.equal((await names("es"))[599], "Estándar");
    await db
      .delete(shippingRates)
      .where(eq(shippingRates.storeId, kickflip.id));
  });

  test("updates store details and region before Stripe is connected", async () => {
    const rayo = await getMemberStore(db, "user_test", "rayo");
    assert.ok(rayo);
    assert.equal(rayo.stripeAccountId, null);

    const updated = await updateStoreSettings(db, rayo.id, {
      name: "Rayo Skate Shop",
      description: "Decks and wheels shipped from Madrid.",
      locales: ["es", "en", "ar"],
      defaultLocale: "es",
      country: "es",
      currency: "eur",
    });
    assert.equal(updated.error, undefined);
    assert.equal(updated.store?.name, "Rayo Skate Shop");
    assert.equal(
      updated.store?.description,
      "Decks and wheels shipped from Madrid.",
    );
    assert.deepEqual(updated.store?.locales, ["es", "en", "ar"]);
    assert.equal(updated.store?.defaultLocale, "es");
    assert.equal(updated.store?.country, "es");
    assert.equal(updated.store?.currency, "eur");
  });

  test("refuses country and currency changes once Stripe is connected", async () => {
    const kickflip = await getMemberStore(db, "user_test", "kickflip");
    assert.ok(kickflip?.stripeAccountId);

    const rejected = await updateStoreSettings(db, kickflip.id, {
      name: "Kickflip Supply Co.",
      description: "Updated street skating gear.",
      locales: ["en", "es", "de"],
      defaultLocale: "en",
      country: "gb",
      currency: "gbp",
    });
    assert.deepEqual(rejected, { error: "region-locked" });

    const updated = await updateStoreSettings(db, kickflip.id, {
      name: "Kickflip Supply Co.",
      description: "Updated street skating gear.",
      locales: ["en", "es", "de"],
      defaultLocale: "en",
    });
    assert.equal(updated.error, undefined);
    assert.equal(updated.store?.name, "Kickflip Supply Co.");
    assert.equal(updated.store?.country, kickflip.country);
    assert.equal(updated.store?.currency, kickflip.currency);
    assert.deepEqual(updated.store?.locales, ["en", "es", "de"]);
  });

  test("saves details, tax and email alerts together", async () => {
    const rayo = await getMemberStore(db, "user_test", "rayo");
    assert.ok(rayo);

    const updated = await updateStoreSettings(db, rayo.id, {
      name: "Rayo Skate",
      description: rayo.description,
      locales: rayo.locales,
      defaultLocale: rayo.defaultLocale,
      tax: { isTaxEnabled: true, taxCode: "txcd_30071000" },
      emailAlerts: { hasAbandonedCartReminders: true, lowStockThreshold: 3 },
    });
    assert.equal(updated.error, undefined);

    const saved = await getMemberStore(db, "user_test", "rayo");
    assert.equal(saved?.name, "Rayo Skate");
    assert.equal(saved?.isTaxEnabled, true);
    assert.equal(saved?.taxCode, "txcd_30071000");
    assert.equal(saved?.hasAbandonedCartReminders, true);
    assert.equal(saved?.lowStockThreshold, 3);

    await updateStoreSettings(db, rayo.id, {
      name: rayo.name,
      description: rayo.description,
      locales: rayo.locales,
      defaultLocale: rayo.defaultLocale,
      tax: { isTaxEnabled: rayo.isTaxEnabled, taxCode: "txcd_30071000" },
      emailAlerts: {
        hasAbandonedCartReminders: rayo.hasAbandonedCartReminders,
        lowStockThreshold: rayo.lowStockThreshold,
      },
    });
  });

  test("keeps tax and email alerts when they aren't sent", async () => {
    const rayo = await getMemberStore(db, "user_test", "rayo");
    assert.ok(rayo);

    await updateStoreSettings(db, rayo.id, {
      name: rayo.name,
      description: rayo.description,
      locales: rayo.locales,
      defaultLocale: rayo.defaultLocale,
    });
    const saved = await getMemberStore(db, "user_test", "rayo");
    assert.equal(saved?.isTaxEnabled, rayo.isTaxEnabled);
    assert.equal(saved?.taxCode, rayo.taxCode);
    assert.equal(saved?.lowStockThreshold, rayo.lowStockThreshold);
  });

  test("saves nothing when a tax code is invalid", async () => {
    const rayo = await getMemberStore(db, "user_test", "rayo");
    assert.ok(rayo);

    await assert.rejects(
      updateStoreSettings(db, rayo.id, {
        name: "Half Saved",
        description: rayo.description,
        locales: rayo.locales,
        defaultLocale: rayo.defaultLocale,
        tax: { isTaxEnabled: false, taxCode: "sports" },
      }),
    );
    assert.equal(
      (await getMemberStore(db, "user_test", "rayo"))?.name,
      rayo.name,
    );
  });
});

describe("listMissingStoreTranslations", () => {
  test("summarizes active products missing each requested locale", async () => {
    const kickflip = await getMemberStore(db, "user_test", "kickflip");
    assert.ok(kickflip);

    const missing = await listMissingStoreTranslations(db, kickflip);
    assert.equal(missing.length, 1);
    const [german] = missing;
    assert.ok(german);
    assert.equal(german.locale, "de");
    assert.equal(german.count, 4);

    await db.insert(productTranslations).values({
      productId: german.firstProductId,
      storeId: kickflip.id,
      locale: "de",
      name: "Deutsches Produkt",
      slug: "deutsches-produkt",
    });

    const after = await listMissingStoreTranslations(db, kickflip);
    assert.equal(after[0]?.count, 3);
  });
});

describe("archiveStore", () => {
  test("hides archived stores, frees a slot and keeps products and orders", async () => {
    const ownerId = "user_archive_owner";
    for (let index = 0; index < maxStoresPerOwner; index++) {
      const created = await createStore(db, {
        name: `Shop ${index}`,
        slug: `arch-${index}`,
        country: "us",
        currency: "usd",
        locales: ["en"],
        defaultLocale: "en",
        ownerId,
      });
      assert.deepEqual(created, { slug: `arch-${index}` });
    }

    const first = await getMemberStore(db, ownerId, "arch-0");
    assert.ok(first);
    const [product] = await db
      .insert(products)
      .values({ storeId: first.id, status: "active" })
      .returning({ id: products.id });
    assert.ok(product);
    await db.insert(orders).values({
      storeId: first.id,
      status: "paid",
      locale: "en",
      currency: "usd",
      subtotal: 2500,
      total: 2500,
      stripeAccountId: "acct_arch",
      stripeCheckoutSessionId: "cs_arch_1",
    });

    assert.equal(await archiveStore(db, first.id, "user_other"), false);
    assert.equal(await archiveStore(db, first.id, ownerId), true);
    assert.equal(await archiveStore(db, first.id, ownerId), false);
    assert.equal(await claimStripeAccount(db, first, "acct_archived"), null);

    assert.equal(await getMemberStore(db, ownerId, "arch-0"), undefined);
    assert.equal(await countOwnerStores(db, ownerId), maxStoresPerOwner - 1);
    assert.deepEqual(
      (await listMemberStores(db, ownerId)).map((store) => store.slug),
      ["arch-1", "arch-2"],
    );

    const replacement = await createStore(db, {
      name: "Fresh Shop",
      slug: "arch-fresh",
      country: "us",
      currency: "usd",
      locales: ["en"],
      defaultLocale: "en",
      ownerId,
    });
    assert.deepEqual(replacement, { slug: "arch-fresh" });

    const keptProducts = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.storeId, first.id));
    const keptOrders = await db
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.storeId, first.id));
    assert.equal(keptProducts.length, 1);
    assert.equal(keptOrders.length, 1);
  });
});
