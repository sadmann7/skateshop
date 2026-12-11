import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";

import {
  cancelOrder,
  markOrderPaid,
  markOrderShipped,
  reserveOrder,
} from "./checkout.ts";
import {
  claimOrderEmail,
  listUnsentOrderEmails,
  markOrderEmailSent,
} from "./order-emails.ts";
import { addOrderNote, listOrderTimeline } from "./order-events.ts";
import { orderEvents, stores, users, variants } from "./schema/index.ts";
import { getStoreBySlug } from "./storefront.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

function isClaimed(email: Awaited<ReturnType<typeof claimOrderEmail>>) {
  return email !== null && email !== "skipped";
}

after(async () => {
  await client.close();
});

const ownerId = "user_timeline_owner";

before(async () => {
  await db
    .insert(users)
    .values({ id: ownerId, email: "owner@example.com", name: "Ana Owner" });
  await db
    .update(stores)
    .set({ stripeAccountId: "acct_rayo", ownerId })
    .where(eq(stores.slug, "rayo"));
});

async function placeOrder(sessionId: string) {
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
      locale: "en",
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
  return { orderId, storeId: store.id };
}

async function payOrder(sessionId: string) {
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
}

function describeEntries(
  timeline: Awaited<ReturnType<typeof listOrderTimeline>>,
) {
  return timeline.map((entry) =>
    entry.type === "email"
      ? `email:${entry.kind}`
      : [entry.kind, entry.actor, entry.userName, entry.body]
          .filter(Boolean)
          .join(":"),
  );
}

describe("order timeline", () => {
  test("records each step with who did it, once", async () => {
    const { orderId, storeId } = await placeOrder("cs_timeline");
    await payOrder("cs_timeline");
    assert.equal(
      await markOrderPaid(db, "acct_rayo", {
        sessionId: "cs_timeline",
        email: null,
        total: 0,
        stripePaymentIntentId: null,
        shippingAddress: null,
        shippingTotal: 0,
        shippingRateName: null,
        discount: null,
        taxTotal: 0,
      }),
      false,
    );
    assert.ok(await markOrderShipped(db, storeId, orderId, null, ownerId));
    assert.ok(await markOrderShipped(db, storeId, orderId, "1Z999", ownerId));
    assert.ok(await markOrderShipped(db, storeId, orderId, "1Z999", ownerId));

    assert.deepEqual(
      describeEntries(await listOrderTimeline(db, storeId, orderId)),
      [
        "placed:buyer",
        "paid:stripe",
        "shipped:owner:Ana Owner",
        "tracking_updated:owner:Ana Owner:1Z999",
      ],
    );
  });

  test("shows order emails once they're sent", async () => {
    const { orderId, storeId } = await placeOrder("cs_timeline_email");
    await payOrder("cs_timeline_email");
    const ids = await listUnsentOrderEmails(db, {
      stripeAccountId: "acct_rayo",
      sessionId: "cs_timeline_email",
    });
    for (const id of ids) {
      assert.ok(isClaimed(await claimOrderEmail(db, id)));
      await markOrderEmailSent(db, id);
    }

    const entries = describeEntries(
      await listOrderTimeline(db, storeId, orderId),
    );
    assert.deepEqual(entries.slice(0, 2), ["placed:buyer", "paid:stripe"]);
    assert.deepEqual(entries.slice(2).sort(), [
      "email:new_order",
      "email:order_confirmation",
    ]);
  });

  test("records a checkout that closed without payment", async () => {
    const { orderId, storeId } = await placeOrder("cs_timeline_expired");
    assert.ok(await cancelOrder(db, "acct_rayo", "cs_timeline_expired"));

    assert.deepEqual(
      describeEntries(await listOrderTimeline(db, storeId, orderId)),
      ["placed:buyer", "expired:stripe"],
    );
  });

  test("fills in steps from the order when it has no events for them", async () => {
    const { orderId, storeId } = await placeOrder("cs_timeline_backfill");
    await payOrder("cs_timeline_backfill");
    await markOrderShipped(db, storeId, orderId, "TRACK1", ownerId);
    await db.delete(orderEvents).where(eq(orderEvents.orderId, orderId));

    assert.deepEqual(
      describeEntries(await listOrderTimeline(db, storeId, orderId)),
      ["placed:buyer", "paid:stripe", "shipped:owner:TRACK1"],
    );
  });

  test("fills in a checkout that closed without payment and has no event for it", async () => {
    const { orderId, storeId } = await placeOrder(
      "cs_timeline_expired_backfill",
    );
    assert.ok(
      await cancelOrder(db, "acct_rayo", "cs_timeline_expired_backfill"),
    );
    await db.delete(orderEvents).where(eq(orderEvents.orderId, orderId));

    assert.deepEqual(
      describeEntries(await listOrderTimeline(db, storeId, orderId)),
      ["placed:buyer", "expired:stripe"],
    );
  });

  test("keeps notes on the store's own orders", async () => {
    const { orderId, storeId } = await placeOrder("cs_timeline_note");
    const kickflip = await getStoreBySlug(db, "kickflip");
    assert.ok(kickflip);

    assert.equal(
      await addOrderNote(db, kickflip.id, orderId, {
        userId: ownerId,
        body: "Not mine",
      }),
      false,
    );
    assert.deepEqual(await listOrderTimeline(db, kickflip.id, orderId), []);
    assert.equal(
      await addOrderNote(db, storeId, orderId, {
        userId: ownerId,
        body: "Gift wrap it",
      }),
      true,
    );

    assert.deepEqual(
      describeEntries(await listOrderTimeline(db, storeId, orderId)),
      ["placed:buyer", "note:owner:Ana Owner:Gift wrap it"],
    );
  });
});
