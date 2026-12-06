import { and, eq, sql } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import * as schema from "./schema/index.ts";
import { demoStores } from "./seed-data.ts";
import { placeholderOwnerId, seed } from "./seed.ts";
import { createTestDb } from "./testing.ts";
import { ensureUser } from "./users.ts";

const { orderItems, orders, products, productTranslations, stores, variants } =
  schema;

const { client, db } = await createTestDb();

async function rejectsWith(promise: Promise<unknown>, constraint: string) {
  await assert.rejects(promise, (error: Error) => {
    const cause = error.cause as { constraint?: string } | undefined;
    assert.equal(cause?.constraint, constraint);
    return true;
  });
}

async function storeBySlug(slug: string) {
  const store = await db.query.stores.findFirst({
    where: eq(stores.slug, slug),
    with: { products: { with: { variants: true } } },
  });
  assert.ok(store, `Expected the ${slug} store.`);
  return store;
}

function newOrder(storeId: string, stripeCheckoutSessionId: string) {
  return {
    storeId,
    email: "buyer@example.com",
    locale: "en",
    currency: "usd",
    subtotal: 999,
    total: 999,
    stripeAccountId: "acct_test",
    stripeCheckoutSessionId,
  };
}

after(async () => {
  await client.close();
});

describe("seed", () => {
  test("creates every demo store, product, translation and variant", async () => {
    const seeded = demoStores
      .flatMap((store) => store.products)
      .filter((product) => !product.isShowcase);

    assert.equal(await db.$count(stores), demoStores.length);
    assert.equal(await db.$count(products), seeded.length);
    assert.equal(
      await db.$count(productTranslations),
      seeded.flatMap((product) => product.translations).length,
    );
    assert.equal(
      await db.$count(variants),
      seeded.flatMap((product) => product.variants).length,
    );
  });

  test("replaces the demo stores when run again, including their orders", async () => {
    const kickflip = await storeBySlug("kickflip");
    await db.insert(orders).values(newOrder(kickflip.id, "cs_test_reseed"));

    await seed(db, "user_test");

    assert.equal(await db.$count(stores), demoStores.length);
    assert.equal(
      await db.$count(
        orders,
        eq(orders.stripeCheckoutSessionId, "cs_test_reseed"),
      ),
      0,
    );
  });

  test("hands the demo stores from the placeholder owner to a real one", async () => {
    await ensureUser(db, placeholderOwnerId);
    await db.update(stores).set({ ownerId: placeholderOwnerId });
    await seed(db, "user_test");

    const kickflip = await storeBySlug("kickflip");
    assert.equal(kickflip.ownerId, "user_test");
  });

  test("leaves a store alone when another owner has its demo slug", async (t) => {
    const rayo = await storeBySlug("rayo");
    await ensureUser(db, "user_merchant");
    await db
      .update(stores)
      .set({ ownerId: "user_merchant" })
      .where(eq(stores.id, rayo.id));
    await db
      .insert(orders)
      .values({ ...newOrder(rayo.id, "cs_live_real"), status: "paid" });
    t.after(async () => {
      await db
        .delete(orders)
        .where(eq(orders.stripeCheckoutSessionId, "cs_live_real"));
      await db
        .update(stores)
        .set({ ownerId: "user_test" })
        .where(eq(stores.id, rayo.id));
    });

    await assert.rejects(seed(db, "user_test"), /belong to another owner/);

    const after = await storeBySlug("rayo");
    assert.equal(after.id, rayo.id);
    assert.equal(after.ownerId, "user_merchant");
    assert.equal(
      await db.$count(
        orders,
        eq(orders.stripeCheckoutSessionId, "cs_live_real"),
      ),
      1,
    );
  });
});

describe("constraints", () => {
  test("stock can't go below zero", async () => {
    const kickflip = await storeBySlug("kickflip");
    const variant = kickflip.products[0]?.variants[0];
    assert.ok(variant);

    await rejectsWith(
      db
        .update(variants)
        .set({
          inventory: sql`${variants.inventory} - ${variant.inventory + 1}`,
        })
        .where(eq(variants.id, variant.id)),
      "variants_inventory_non_negative",
    );
  });

  test("a checkout session creates at most one order", async () => {
    const kickflip = await storeBySlug("kickflip");
    const order = newOrder(kickflip.id, "cs_test_duplicate");
    await db.insert(orders).values(order);

    await rejectsWith(
      db.insert(orders).values(order),
      "orders_stripeCheckoutSessionId_unique",
    );
  });

  test("a translation can't attach one store's product to another store", async () => {
    const kickflip = await storeBySlug("kickflip");
    const rayo = await storeBySlug("rayo");
    const product = kickflip.products[0];
    assert.ok(product);

    await rejectsWith(
      db.insert(productTranslations).values({
        productId: product.id,
        storeId: rayo.id,
        locale: "fr",
        name: "Planche",
        slug: "planche",
      }),
      "product_translations_product_fk",
    );
  });

  test("an order can't include another store's variant", async () => {
    const kickflip = await storeBySlug("kickflip");
    const rayo = await storeBySlug("rayo");
    const variant = rayo.products[0]?.variants[0];
    assert.ok(variant);

    const [order] = await db
      .insert(orders)
      .values(newOrder(kickflip.id, "cs_test_cross_store"))
      .returning();
    assert.ok(order);

    await rejectsWith(
      db.insert(orderItems).values({
        orderId: order.id,
        storeId: kickflip.id,
        variantId: variant.id,
        productName: "Lightning Deck",
        variantName: variant.name,
        unitPrice: variant.price,
        quantity: 1,
      }),
      "order_items_variant_fk",
    );
  });

  test("a product slug can't hold characters that change its URL", async () => {
    const kickflip = await storeBySlug("kickflip");
    const product = kickflip.products[0];
    assert.ok(product);

    for (const slug of ["a/b", "a?b", "a#b", "a%41", "a b", ".", ".."]) {
      await rejectsWith(
        db.insert(productTranslations).values({
          productId: product.id,
          storeId: kickflip.id,
          locale: "fr",
          name: slug,
          slug,
        }),
        "product_translations_slug_format",
      );
    }
  });

  test("a slug belongs to one product in a store, whatever the locale", async () => {
    const kickflip = await storeBySlug("kickflip");
    const [deck, wheels] = kickflip.products;
    assert.ok(deck && wheels);
    const [deckSpanish] = await db
      .select({ slug: productTranslations.slug })
      .from(productTranslations)
      .where(
        and(
          eq(productTranslations.productId, deck.id),
          eq(productTranslations.locale, "es"),
        ),
      );
    assert.ok(deckSpanish);

    await rejectsWith(
      db.insert(productTranslations).values({
        productId: wheels.id,
        storeId: kickflip.id,
        locale: "fr",
        name: "Roues",
        slug: deckSpanish.slug,
      }),
      "product_translations_slug_one_product",
    );

    await db.insert(productTranslations).values({
      productId: deck.id,
      storeId: kickflip.id,
      locale: "fr",
      name: "Planche",
      slug: deckSpanish.slug,
    });
    await db
      .delete(productTranslations)
      .where(
        and(
          eq(productTranslations.productId, deck.id),
          eq(productTranslations.locale, "fr"),
        ),
      );
  });

  test("a store's default locale must be one of its locales", async () => {
    await rejectsWith(
      db.insert(stores).values({
        slug: "no-locale",
        name: "No Locale",
        ownerId: "user_test",
        defaultLocale: "fr",
        locales: ["en"],
      }),
      "stores_default_locale_enabled",
    );
  });

  test("a store slug must work as a subdomain", async () => {
    await db
      .insert(stores)
      .values({ slug: "abc", name: "Abc", ownerId: "user_test" });

    for (const slug of [
      "Kickflip",
      "kick flip",
      "-kickflip",
      "kickflip-",
      "xn--kickflip",
      "k",
      "ab",
      "a".repeat(64),
    ]) {
      await rejectsWith(
        db.insert(stores).values({ slug, name: slug, ownerId: "user_test" }),
        "stores_slug_format",
      );
    }
  });

  test("a store can't take a subdomain the platform keeps", async () => {
    for (const slug of schema.reservedStoreSlugs) {
      await rejectsWith(
        db.insert(stores).values({ slug, name: slug, ownerId: "user_test" }),
        "stores_slug_format",
      );
    }
  });

  test("a store accent color must be uppercase six-digit hex or null", async () => {
    for (const accentColor of ["#ffc800", "FFC800", "#FFF", "yellow", ""]) {
      await rejectsWith(
        db.insert(stores).values({
          slug: "bad-color",
          name: "Bad Color",
          ownerId: "user_test",
          accentColor,
        }),
        "stores_accent_color_format",
      );
    }
  });
});
