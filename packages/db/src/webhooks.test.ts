import { eq, sql } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";

import { stores, webhookDeliveries, webhookEndpoints } from "./schema/index.ts";
import { createTestDb } from "./testing.ts";
import {
  claimDueWebhookDeliveries,
  createWebhookEndpoint,
  type DeliveryAttempt,
  endpointFailureLimit,
  getRetryDelaySeconds,
  getWebhookEndpoint,
  listWebhookDeliveries,
  maxDeliveryAttempts,
  maxWebhookEndpoints,
  queueTestWebhook,
  queueWebhookEvent,
  recordWebhookAttempt,
  resendWebhookDelivery,
  setWebhookEndpointEnabled,
} from "./webhooks.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

let storeId: string;
let otherStoreId: string;

before(async () => {
  const rows = await db
    .select({ id: stores.id, slug: stores.slug })
    .from(stores)
    .orderBy(stores.slug);
  const rayo = rows.find((row) => row.slug === "rayo");
  const other = rows.find((row) => row.slug !== "rayo");
  assert.ok(rayo && other);
  storeId = rayo.id;
  otherStoreId = other.id;
});

beforeEach(async () => {
  await db.delete(webhookEndpoints);
});

const failure: DeliveryAttempt = {
  isSuccess: false,
  statusCode: 500,
  error: null,
  responseBody: "nope",
  durationMs: 12,
};

const success: DeliveryAttempt = {
  isSuccess: true,
  statusCode: 200,
  error: null,
  responseBody: "ok",
  durationMs: 8,
};

async function addEndpoint(
  events: Parameters<typeof queueWebhookEvent>[2][] = ["order.paid"],
  forStore = storeId,
) {
  const created = await createWebhookEndpoint(db, forStore, {
    url: "https://example.com/hooks",
    description: null,
    events,
  });
  assert.ok("id" in created);
  return created.id;
}

async function makeDue() {
  await db
    .update(webhookDeliveries)
    .set({ nextAttemptAt: sql`now() - interval '1 second'` });
}

describe("getRetryDelaySeconds", () => {
  test("backs off from a minute to a day, with up to 10% added", () => {
    assert.deepEqual(
      Array.from({ length: maxDeliveryAttempts - 1 }, (_, index) =>
        getRetryDelaySeconds(index + 1, 0),
      ),
      [60, 300, 1800, 7200, 21600, 43200, 86400],
    );
    assert.equal(getRetryDelaySeconds(1, 1), 66);
    assert.equal(getRetryDelaySeconds(7, 0.5), 90720);
    assert.equal(getRetryDelaySeconds(20, 0), 86400);
  });
});

describe("queueWebhookEvent", () => {
  test("queues one delivery per enabled endpoint that subscribes to the event", async () => {
    const paid = await addEndpoint(["order.paid", "order.shipped"]);
    const products = await addEndpoint(["product.updated"]);
    const off = await addEndpoint(["order.paid"]);
    await setWebhookEndpointEnabled(db, storeId, off, false);
    await addEndpoint(["order.paid"], otherStoreId);

    const eventId = await queueWebhookEvent(db, storeId, "order.paid", {
      object: "order",
      id: "order_1",
      status: "paid",
    });
    assert.ok(eventId);

    const deliveries = await db.select().from(webhookDeliveries);
    assert.deepEqual(
      deliveries.map((delivery) => delivery.endpointId),
      [paid],
    );
    assert.equal(
      (await listWebhookDeliveries(db, storeId, products)).length,
      0,
    );

    const [delivery] = await listWebhookDeliveries(db, storeId, paid);
    assert.ok(delivery);
    const payload = delivery.payload as {
      id: string;
      type: string;
      api_version: string;
      created_at: string;
      store: { id: string; slug: string };
      data: { object: Record<string, unknown> };
    };
    assert.equal(payload.id, `evt_${eventId.replaceAll("-", "")}`);
    assert.equal(payload.type, "order.paid");
    assert.equal(payload.api_version, "v1");
    assert.match(
      payload.created_at,
      /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/,
    );
    assert.deepEqual(payload.store, { id: storeId, slug: "rayo" });
    assert.deepEqual(payload.data.object, {
      object: "order",
      id: "order_1",
      status: "paid",
    });
  });

  test("records nothing when no endpoint listens", async () => {
    await addEndpoint(["product.created"]);
    assert.equal(
      await queueWebhookEvent(db, storeId, "order.paid", {
        object: "order",
        id: "x",
      }),
      null,
    );
  });

  test("sends nothing for a change that rolls back", async () => {
    await addEndpoint(["order.paid"]);
    await assert.rejects(
      db.transaction(async (tx) => {
        await queueWebhookEvent(tx, storeId, "order.paid", {
          object: "order",
          id: "rolled_back",
        });
        throw new Error("rollback");
      }),
    );
    assert.equal((await db.select().from(webhookDeliveries)).length, 0);
  });
});

describe("delivery attempts", () => {
  test("claims a due delivery once until its lease runs out", async () => {
    await addEndpoint();
    await queueWebhookEvent(db, storeId, "order.paid", {
      object: "order",
      id: "o",
    });

    const [first, second] = await Promise.all([
      claimDueWebhookDeliveries(db),
      claimDueWebhookDeliveries(db),
    ]);
    assert.equal(first.length + second.length, 1);
    const [claimed] = [...first, ...second];
    assert.ok(claimed);
    assert.equal(claimed.url, "https://example.com/hooks");
    assert.match(claimed.secret, /^whsec_/);
    assert.match(claimed.messageId, /^evt_/);
    assert.equal(JSON.parse(claimed.body).type, "order.paid");
    assert.equal((await claimDueWebhookDeliveries(db)).length, 0);

    await db
      .update(webhookDeliveries)
      .set({ claimedAt: sql`now() - interval '6 minutes'` });
    assert.equal((await claimDueWebhookDeliveries(db)).length, 1);
  });

  test("retries on the backoff schedule, then gives up after the last attempt", async () => {
    await addEndpoint();
    await queueWebhookEvent(db, storeId, "order.paid", {
      object: "order",
      id: "o",
    });

    const statuses = [];
    const delays = [];
    for (let attempt = 1; attempt <= maxDeliveryAttempts; attempt++) {
      await makeDue();
      const [claimed] = await claimDueWebhookDeliveries(db);
      assert.ok(claimed, `attempt ${attempt} is due`);
      statuses.push(await recordWebhookAttempt(db, claimed.id, failure, 0));
      const [row] = await db
        .select({
          delay: sql<number>`round(extract(epoch from ${webhookDeliveries.nextAttemptAt} - ${webhookDeliveries.lastAttemptAt}))::int`,
          attempts: webhookDeliveries.attempts,
        })
        .from(webhookDeliveries);
      assert.equal(row?.attempts, attempt);
      delays.push(row?.delay);
    }
    assert.deepEqual(statuses, [
      ...Array<string>(maxDeliveryAttempts - 1).fill("pending"),
      "failed",
    ]);
    assert.deepEqual(
      delays.slice(0, -1),
      [60, 300, 1800, 7200, 21600, 43200, 86400],
    );
    await makeDue();
    assert.equal((await claimDueWebhookDeliveries(db)).length, 0);
  });

  test("doesn't send a retry before it's due", async () => {
    await addEndpoint();
    await queueWebhookEvent(db, storeId, "order.paid", {
      object: "order",
      id: "o",
    });
    const [claimed] = await claimDueWebhookDeliveries(db);
    assert.ok(claimed);
    await recordWebhookAttempt(db, claimed.id, failure, 0);
    assert.equal((await claimDueWebhookDeliveries(db)).length, 0);

    assert.equal(
      await resendWebhookDelivery(db, otherStoreId, claimed.id),
      false,
    );
    assert.equal(await resendWebhookDelivery(db, storeId, claimed.id), true);
    assert.equal((await claimDueWebhookDeliveries(db)).length, 1);
  });

  test("sends a new event ahead of overdue retries", async () => {
    await addEndpoint();
    await queueWebhookEvent(db, storeId, "order.paid", {
      object: "order",
      id: "retry",
    });
    const [retry] = await claimDueWebhookDeliveries(db);
    assert.ok(retry);
    await recordWebhookAttempt(db, retry.id, failure, 0);
    await db
      .update(webhookDeliveries)
      .set({ nextAttemptAt: sql`now() - interval '1 hour'` });

    await queueWebhookEvent(db, storeId, "order.paid", {
      object: "order",
      id: "new",
    });
    const [claimed] = await claimDueWebhookDeliveries(db, { limit: 1 });
    assert.equal(JSON.parse(claimed?.body ?? "{}").data.object.id, "new");
  });

  test("turns an endpoint off after deliveries keep failing, and a success resets the count", async () => {
    const endpointId = await addEndpoint();
    await db
      .update(webhookEndpoints)
      .set({ consecutiveFailures: endpointFailureLimit - 2 });

    async function exhaust() {
      await queueWebhookEvent(db, storeId, "order.paid", {
        object: "order",
        id: "o",
      });
      await db
        .update(webhookDeliveries)
        .set({ attempts: maxDeliveryAttempts - 1 })
        .where(eq(webhookDeliveries.status, "pending"));
      const [claimed] = await claimDueWebhookDeliveries(db);
      assert.ok(claimed);
      assert.equal(
        await recordWebhookAttempt(db, claimed.id, failure),
        "failed",
      );
    }

    await exhaust();
    let endpoint = await getWebhookEndpoint(db, storeId, endpointId);
    assert.equal(endpoint?.disabledAt, null);

    await queueTestWebhook(db, storeId, endpointId);
    const [ping] = await claimDueWebhookDeliveries(db);
    assert.ok(ping);
    assert.equal(await recordWebhookAttempt(db, ping.id, failure), "failed");
    endpoint = await getWebhookEndpoint(db, storeId, endpointId);
    assert.equal(endpoint?.consecutiveFailures, endpointFailureLimit - 1);

    await exhaust();
    endpoint = await getWebhookEndpoint(db, storeId, endpointId);
    assert.ok(endpoint?.disabledAt);
    assert.equal(endpoint.disabledReason, "failing");
    assert.equal(
      await queueWebhookEvent(db, storeId, "order.paid", {
        object: "order",
        id: "after",
      }),
      null,
    );

    await queueTestWebhook(db, storeId, endpointId);
    const [testWhileOff] = await claimDueWebhookDeliveries(db);
    assert.ok(testWhileOff, "a test still reaches an endpoint that's off");
    await recordWebhookAttempt(db, testWhileOff.id, success);

    await setWebhookEndpointEnabled(db, storeId, endpointId, true);
    endpoint = await getWebhookEndpoint(db, storeId, endpointId);
    assert.equal(endpoint?.disabledAt, null);
    assert.equal(endpoint?.consecutiveFailures, 0);
  });

  test("holds an off endpoint's queued deliveries until it's back on", async () => {
    const endpointId = await addEndpoint();
    await queueWebhookEvent(db, storeId, "order.paid", {
      object: "order",
      id: "o",
    });
    await setWebhookEndpointEnabled(db, storeId, endpointId, false);
    assert.equal((await claimDueWebhookDeliveries(db)).length, 0);
    await setWebhookEndpointEnabled(db, storeId, endpointId, true);
    assert.equal((await claimDueWebhookDeliveries(db)).length, 1);
  });
});

describe("createWebhookEndpoint", () => {
  test("gives each endpoint its own secret and caps how many a store has", async () => {
    const ids = [];
    for (let index = 0; index < maxWebhookEndpoints; index++) {
      ids.push(await addEndpoint());
    }
    const secrets = await Promise.all(
      ids.map(
        async (id) => (await getWebhookEndpoint(db, storeId, id))?.secret,
      ),
    );
    assert.equal(new Set(secrets).size, maxWebhookEndpoints);
    assert.ok(
      secrets.every((secret) => /^whsec_[\w+/]{43}=$/.test(secret ?? "")),
    );
    assert.deepEqual(
      await createWebhookEndpoint(db, storeId, {
        url: "https://example.com/one-more",
        description: null,
        events: ["order.paid"],
      }),
      { error: "limit" },
    );
    assert.equal(await getWebhookEndpoint(db, otherStoreId, ids[0]!), null);
  });
});
