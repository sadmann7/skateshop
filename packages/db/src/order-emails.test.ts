import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";

import type { StripeRefund } from "./refunds.ts";

import {
  markOrderPaid,
  markOrderShipped,
  reserveOrder,
  syncOrderRefund,
} from "./checkout.ts";
import {
  claimOrderEmail,
  failExpiredOrderEmails,
  listStaleOrderEmails,
  listUnsentOrderEmails,
  markOrderEmailFailed,
  markOrderEmailSent,
  releaseOrderEmail,
} from "./order-emails.ts";
import { orderEmails, stores, users, variants } from "./schema/index.ts";
import { getStoreBySlug } from "./storefront.ts";
import { createTestDb } from "./testing.ts";
import { deleteClerkUser } from "./users.ts";

const { client, db } = await createTestDb();

function isClaimed(email: Awaited<ReturnType<typeof claimOrderEmail>>) {
  return email !== null && email !== "skipped";
}

after(async () => {
  await client.close();
});

const ownerId = "user_email_owner";

before(async () => {
  await db
    .insert(users)
    .values({ id: ownerId, email: "owner@example.com", name: "Owner" });
  await db
    .update(stores)
    .set({ stripeAccountId: "acct_rayo", ownerId })
    .where(eq(stores.slug, "rayo"));
});

async function placeOrder(sessionId: string, locale: string) {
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
      locale,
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

const payment = (sessionId: string) => ({
  sessionId,
  email: "buyer@example.com",
  total: 22500,
  stripePaymentIntentId: `pi_${sessionId}`,
  shippingAddress: null,
  shippingTotal: 0,
  shippingRateName: null,
  discount: null,
  taxTotal: 0,
});

async function emailsOf(orderId: string) {
  return db
    .select()
    .from(orderEmails)
    .where(eq(orderEmails.orderId, orderId))
    .orderBy(orderEmails.key);
}

async function claimAll(scope: Parameters<typeof listUnsentOrderEmails>[1]) {
  const ids = await listUnsentOrderEmails(db, scope);
  const claimed = [];
  for (const id of ids) {
    const email = await claimOrderEmail(db, id);
    if (email && email !== "skipped") claimed.push(email);
  }
  return claimed;
}

function refund(amountRefunded: number, refunds: StripeRefund[]) {
  return {
    paymentIntentId: "pi_cs_email_refund_failed",
    amount: 22500,
    amountRefunded,
    isFullyRefunded: false,
    refunds,
  };
}

describe("order emails", () => {
  test("queues the owner's and buyer's emails once however often payment is retried", async () => {
    const order = await placeOrder("cs_email_retry", "en");
    const scope = { stripeAccountId: "acct_rayo", sessionId: "cs_email_retry" };

    assert.equal(
      await markOrderPaid(db, "acct_rayo", payment("cs_email_retry")),
      true,
    );
    assert.equal(
      await markOrderPaid(db, "acct_rayo", payment("cs_email_retry")),
      false,
    );
    assert.deepEqual(
      (await emailsOf(order.orderId)).map((email) => email.kind),
      ["new_order", "order_confirmation"],
    );

    const ids = await listUnsentOrderEmails(db, scope);
    assert.equal(ids.length, 2);
    const [first] = ids;
    assert.ok(first);
    assert.ok(isClaimed(await claimOrderEmail(db, first)));
    assert.equal(await claimOrderEmail(db, first), null);

    await releaseOrderEmail(db, first);
    assert.ok(isClaimed(await claimOrderEmail(db, first)));
    for (const id of ids) await markOrderEmailSent(db, id);

    assert.equal(
      await markOrderPaid(db, "acct_rayo", payment("cs_email_retry")),
      false,
    );
    assert.deepEqual(await listUnsentOrderEmails(db, scope), []);
    assert.equal((await emailsOf(order.orderId)).length, 2);
  });

  test("lets another sender take over a claim left behind", async () => {
    await placeOrder("cs_email_lease", "en");
    await markOrderPaid(db, "acct_rayo", payment("cs_email_lease"));
    const [id] = await listUnsentOrderEmails(db, {
      stripeAccountId: "acct_rayo",
      sessionId: "cs_email_lease",
    });
    assert.ok(id);

    const now = new Date();
    assert.ok(isClaimed(await claimOrderEmail(db, id, now)));
    assert.equal(
      await claimOrderEmail(db, id, new Date(now.getTime() + 60_000)),
      null,
    );
    assert.ok(
      isClaimed(
        await claimOrderEmail(db, id, new Date(now.getTime() + 10 * 60_000)),
      ),
    );
  });

  test("writes to the owner in the store's language and to the buyer in theirs", async () => {
    await placeOrder("cs_email_locale", "en");
    await markOrderPaid(db, "acct_rayo", payment("cs_email_locale"));

    const claimed = await claimAll({
      stripeAccountId: "acct_rayo",
      sessionId: "cs_email_locale",
    });
    const owner = claimed.find((email) => email.kind === "new_order");
    const buyer = claimed.find((email) => email.kind === "order_confirmation");
    assert.deepEqual(owner?.recipient, {
      email: "owner@example.com",
      locale: "ar",
    });
    assert.deepEqual(buyer?.recipient, {
      email: "buyer@example.com",
      locale: "en",
    });
    assert.equal(buyer?.store.slug, "rayo");
    assert.equal(buyer?.order.items.length, 1);
  });

  test("skips the owner's email once their details were cleared", async () => {
    const order = await placeOrder("cs_email_deleted", "ar");
    await markOrderPaid(db, "acct_rayo", payment("cs_email_deleted"));
    await deleteClerkUser(db, ownerId);

    const owner = (await emailsOf(order.orderId)).find(
      (email) => email.kind === "new_order",
    );
    assert.ok(owner);
    assert.equal(await claimOrderEmail(db, owner.id), "skipped");
    assert.equal(await claimOrderEmail(db, owner.id), null);

    const claimed = await claimAll({
      stripeAccountId: "acct_rayo",
      sessionId: "cs_email_deleted",
    });
    assert.deepEqual(
      claimed.map((email) => email.kind),
      ["order_confirmation"],
    );
    const [skipped] = (await emailsOf(order.orderId)).filter(
      (email) => email.kind === "new_order",
    );
    assert.ok(skipped?.skippedAt);
    assert.equal(skipped?.sentAt, null);
  });

  test("queues the shipped email once, not on a tracking number change", async () => {
    const order = await placeOrder("cs_email_ship", "ar");
    await markOrderPaid(db, "acct_rayo", payment("cs_email_ship"));

    assert.ok(
      await markOrderShipped(
        db,
        order.storeId,
        order.orderId,
        null,
        "user_test",
      ),
    );
    assert.ok(
      await markOrderShipped(
        db,
        order.storeId,
        order.orderId,
        "1Z999",
        "user_test",
      ),
    );
    const shipped = (await emailsOf(order.orderId)).filter(
      (email) => email.kind === "order_shipped",
    );
    assert.equal(shipped.length, 1);
  });

  test("queues a refund email each time the refunded amount grows, once per webhook", async () => {
    const order = await placeOrder("cs_email_refund", "ar");
    await markOrderPaid(db, "acct_rayo", payment("cs_email_refund"));
    const partial = {
      paymentIntentId: "pi_cs_email_refund",
      amount: 22500,
      amountRefunded: 5000,
      isFullyRefunded: false,
      refunds: [],
    };

    await syncOrderRefund(db, "acct_rayo", partial);
    await syncOrderRefund(db, "acct_rayo", partial);
    await syncOrderRefund(db, "acct_rayo", {
      ...partial,
      amountRefunded: 22500,
      isFullyRefunded: true,
      refunds: [],
    });
    await syncOrderRefund(db, "acct_rayo", {
      ...partial,
      amountRefunded: 22500,
      isFullyRefunded: true,
      refunds: [],
    });

    const refunds = (await emailsOf(order.orderId))
      .filter((email) => email.kind === "order_refunded")
      .map((email) => email.amount)
      .sort((a, b) => (a ?? 0) - (b ?? 0));
    assert.deepEqual(refunds, [5000, 17500]);
  });

  test("queues a refund made after a failed one of the same size", async () => {
    const order = await placeOrder("cs_email_refund_failed", "en");
    await markOrderPaid(db, "acct_rayo", payment("cs_email_refund_failed"));
    const pending = {
      id: "re_first",
      amount: 5000,
      status: "pending",
      orderRefundId: null,
    };
    const failed = { ...pending, status: "failed" };
    const retry = { ...pending, id: "re_retry", status: "succeeded" };
    await syncOrderRefund(db, "acct_rayo", refund(5000, [pending]));
    await syncOrderRefund(db, "acct_rayo", refund(0, [failed]));
    assert.ok(
      !(await emailsOf(order.orderId)).some(
        (email) => email.kind === "order_refunded",
      ),
    );
    await syncOrderRefund(db, "acct_rayo", refund(5000, [failed, retry]));

    const refunds = (await emailsOf(order.orderId)).filter(
      (email) => email.kind === "order_refunded",
    );
    assert.equal(refunds.length, 1);
    assert.equal(refunds[0]?.amount, 5000);
    assert.equal(refunds[0]?.refundedTotal, 5000);
  });

  test("leaves failed emails alone and offers unclaimed old ones for a retry", async () => {
    await db
      .update(users)
      .set({ email: "owner@example.com", deletedAt: null })
      .where(eq(users.id, ownerId));
    const order = await placeOrder("cs_email_stale", "en");
    await markOrderPaid(db, "acct_rayo", payment("cs_email_stale"));
    const scope = { stripeAccountId: "acct_rayo", sessionId: "cs_email_stale" };
    const [failed, stale] = await listUnsentOrderEmails(db, scope);
    assert.ok(failed && stale);

    assert.ok(isClaimed(await claimOrderEmail(db, failed)));
    await markOrderEmailFailed(db, failed, "Resend: validation_error");
    assert.deepEqual(await listUnsentOrderEmails(db, scope), [stale]);

    const later = new Date(Date.now() + 60 * 60_000);
    const listed = await listStaleOrderEmails(db, later, { now: later });
    assert.ok(listed.includes(stale));
    assert.ok(!listed.includes(failed));
    assert.ok(!(await listStaleOrderEmails(db, new Date(0))).includes(stale));
    const skipped = await listStaleOrderEmails(db, later, {
      now: later,
      exclude: [stale],
    });
    assert.ok(!skipped.includes(stale));

    assert.ok(isClaimed(await claimOrderEmail(db, stale)));
    assert.ok(!(await listStaleOrderEmails(db, later)).includes(stale));

    await releaseOrderEmail(db, stale, "Resend: monthly_quota_exceeded");
    assert.ok((await failExpiredOrderEmails(db, later)) >= 1);
    const row = (await emailsOf(order.orderId)).find(
      (email) => email.id === stale,
    );
    assert.ok(row?.failedAt);
    assert.equal(row?.error, "Resend: monthly_quota_exceeded");
  });
});
