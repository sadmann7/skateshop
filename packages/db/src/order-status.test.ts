import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";

import { markOrderPaid, markOrderShipped, reserveOrder } from "./checkout.ts";
import { claimOrderEmail, listUnsentOrderEmails } from "./order-emails.ts";
import { addOrderNote } from "./order-events.ts";
import { getOrderByStatusToken } from "./order-status.ts";
import * as schema from "./schema/index.ts";
import { getStoreBySlug } from "./storefront.ts";
import { createTestDb } from "./testing.ts";

const { orders, stores, users, variants } = schema;

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

const ownerId = "user_status_owner";

before(async () => {
  await db
    .insert(users)
    .values({ id: ownerId, email: "owner@example.com", name: "Ana Owner" });
  await db
    .update(stores)
    .set({ stripeAccountId: "acct_rayo", ownerId })
    .where(eq(stores.slug, "rayo"));
});

async function placePaidOrder(sessionId: string) {
  const store = await getStoreBySlug(db, "rayo");
  assert.ok(store);
  const [variant] = await db
    .select({ id: variants.id })
    .from(variants)
    .where(eq(variants.storeId, store.id))
    .limit(1);
  assert.ok(variant);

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
          variantId: variant.id,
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
  const [order] = await db
    .select({ statusToken: orders.statusToken })
    .from(orders)
    .where(eq(orders.id, orderId));
  assert.ok(order);
  return { orderId, storeId: store.id, token: order.statusToken };
}

describe("order status tokens", () => {
  test("gives each order its own unguessable token", async () => {
    const first = await placePaidOrder("cs_status_token_a");
    const second = await placePaidOrder("cs_status_token_b");

    assert.match(first.token, /^[0-9a-f]{64}$/);
    assert.notEqual(first.token, second.token);
    assert.ok(!first.token.includes(first.orderId.replaceAll("-", "")));
  });

  test("gives orders placed before the migration a token each", async (t) => {
    const migrationsFolder = new URL("../drizzle", import.meta.url).pathname;
    const folder = await mkdtemp(join(tmpdir(), "skateshop-status-"));
    const upgraded = new PGlite({ extensions: { btree_gist, pg_trgm } });
    t.after(async () => {
      await upgraded.close();
      await rm(folder, { recursive: true });
    });
    await cp(migrationsFolder, folder, { recursive: true });
    const journalPath = join(folder, "meta/_journal.json");
    const journal = await readFile(journalPath, "utf8");
    const parsed = JSON.parse(journal) as { entries: { tag: string }[] };
    const before = parsed.entries.findIndex(
      (entry) => entry.tag === "0026_order_status_tokens",
    );
    assert.ok(before > 0);
    await writeFile(
      journalPath,
      JSON.stringify({ ...parsed, entries: parsed.entries.slice(0, before) }),
    );

    const upgradedDb = drizzle(upgraded, { schema, casing: "snake_case" });
    const migrationsSchema = "skateshop";
    await migrate(upgradedDb, { migrationsFolder: folder, migrationsSchema });
    await upgraded.exec(`
      set search_path to skateshop;
      insert into users (id) values ('user_legacy');
      insert into stores (id, slug, name, owner_id, country)
        values ('00000000-0000-4000-8000-000000000001', 'legacy', 'Legacy', 'user_legacy', 'us');
      insert into orders (store_id, locale, currency, subtotal, total, stripe_account_id, stripe_checkout_session_id)
      values
        ('00000000-0000-4000-8000-000000000001', 'en', 'usd', 100, 100, 'acct_legacy', 'cs_legacy_1'),
        ('00000000-0000-4000-8000-000000000001', 'en', 'usd', 200, 200, 'acct_legacy', 'cs_legacy_2');
    `);
    await writeFile(journalPath, journal);
    await migrate(upgradedDb, { migrationsFolder: folder, migrationsSchema });

    const tokens = await upgradedDb
      .select({ token: orders.statusToken })
      .from(orders);
    assert.equal(tokens.length, 2);
    for (const { token } of tokens) assert.match(token, /^[0-9a-f]{64}$/);
    assert.notEqual(tokens[0]?.token, tokens[1]?.token);
  });

  test("puts the token in the buyer's order emails", async () => {
    const { token } = await placePaidOrder("cs_status_email");
    const ids = await listUnsentOrderEmails(db, {
      stripeAccountId: "acct_rayo",
      sessionId: "cs_status_email",
    });
    const emails = await Promise.all(ids.map((id) => claimOrderEmail(db, id)));
    const confirmation = emails
      .flatMap((email) => (email && email !== "skipped" ? [email] : []))
      .find((email) => email.kind === "order_confirmation");
    assert.equal(confirmation?.order.statusToken, token);
  });
});

describe("getOrderByStatusToken", () => {
  test("shows the buyer's order with tracking and without the owner's notes", async () => {
    const { orderId, storeId, token } = await placePaidOrder("cs_status_view");
    assert.ok(
      await addOrderNote(db, storeId, orderId, {
        userId: ownerId,
        body: "Buyer seems rude",
      }),
    );
    assert.ok(await markOrderShipped(db, storeId, orderId, null, ownerId));
    assert.ok(await markOrderShipped(db, storeId, orderId, "1Z999", ownerId));

    const order = await getOrderByStatusToken(db, storeId, token);
    assert.ok(order);
    assert.equal(order.id, orderId);
    assert.equal(order.status, "fulfilled");
    assert.equal(order.trackingNumber, "1Z999");
    assert.equal(order.total, 22500);
    assert.deepEqual(
      order.items.map((item) => [item.productName, item.quantity]),
      [["Rayo Deck", 1]],
    );
    assert.deepEqual(
      order.history.map((entry) =>
        "trackingNumber" in entry
          ? `${entry.kind}:${entry.trackingNumber ?? ""}`
          : entry.kind,
      ),
      ["placed", "paid", "shipped:", "tracking_updated:1Z999"],
    );
    assert.ok(!JSON.stringify(order).includes("Buyer seems rude"));
    assert.ok(!JSON.stringify(order).includes("Ana Owner"));
    assert.ok(!("email" in order));
    assert.ok(!("stripePaymentIntentId" in order));
  });

  test("finds nothing for another store, a wrong token or an order ID", async () => {
    const { orderId, storeId, token } = await placePaidOrder("cs_status_scope");
    const kickflip = await getStoreBySlug(db, "kickflip");
    assert.ok(kickflip);

    assert.equal(await getOrderByStatusToken(db, kickflip.id, token), null);
    const wrong = `${token.slice(0, -1)}${token.endsWith("0") ? "1" : "0"}`;
    assert.equal(await getOrderByStatusToken(db, storeId, wrong), null);
    assert.equal(await getOrderByStatusToken(db, storeId, orderId), null);
    assert.equal(await getOrderByStatusToken(db, storeId, ""), null);
  });
});
