import {
  and,
  arrayContains,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import { randomBytes } from "node:crypto";

import type { Database } from "./index.ts";

import {
  stores,
  webhookDeliveries,
  webhookEndpoints,
  webhookEvents,
  type WebhookEventType,
} from "./schema/index.ts";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export const webhookApiVersion = "v1";

export const subscribableWebhookEvents: readonly Exclude<
  WebhookEventType,
  "ping"
>[] = [
  "order.paid",
  "order.shipped",
  "order.refunded",
  "product.created",
  "product.updated",
  "inventory.updated",
];

export const maxWebhookEndpoints = 10;

export const maxDeliveryAttempts = 8;

/** Consecutive deliveries that use up every attempt before an endpoint is turned off. */
export const endpointFailureLimit = 5;

const retryDelaysSeconds = [60, 300, 1800, 7200, 21600, 43200, 86400];

const claimLeaseMs = 5 * 60 * 1000;

const retentionDays = 30;

/** Seconds to wait before the next attempt after the given number of failed attempts, with up to 10% added at random so retries don't arrive together. */
export function getRetryDelaySeconds(
  failedAttempts: number,
  random = Math.random(),
) {
  const base =
    retryDelaysSeconds[
      Math.min(failedAttempts, retryDelaysSeconds.length) - 1
    ] ?? retryDelaysSeconds[0]!;
  return Math.round(base * (1 + Math.min(Math.max(random, 0), 1) * 0.1));
}

/** Makes a signing secret in the Standard Webhooks format. */
export function createWebhookSecret() {
  return `whsec_${randomBytes(32).toString("base64")}`;
}

export interface WebhookObject {
  object: string;
  id: string;
  [field: string]: unknown;
}

function eventPayloadSql(
  eventId: string,
  type: WebhookEventType,
  object: WebhookObject,
) {
  return sql`jsonb_build_object(
    'id', ${`evt_${eventId.replaceAll("-", "")}`}::text,
    'type', ${type}::text,
    'api_version', ${webhookApiVersion}::text,
    'created_at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'store', jsonb_build_object('id', ${stores.id}, 'slug', ${stores.slug}),
    'data', jsonb_build_object('object', ${JSON.stringify(object)}::jsonb)
  )`;
}

/** Records an event for every enabled endpoint of the store that subscribes to it, in the caller's transaction, so it's sent only if the change commits. */
export async function queueWebhookEvent(
  tx: Transaction | Database,
  storeId: string,
  type: Exclude<WebhookEventType, "ping">,
  object: WebhookObject,
) {
  const [eventId] = await queueWebhookEvents(tx, storeId, type, [object]);
  return eventId ?? null;
}

/** Records one event per object, as `queueWebhookEvent` does, looking up the store's endpoints once. */
export async function queueWebhookEvents(
  tx: Transaction | Database,
  storeId: string,
  type: Exclude<WebhookEventType, "ping">,
  objects: WebhookObject[],
) {
  if (objects.length === 0) return [];
  const endpoints = await tx
    .select({ id: webhookEndpoints.id })
    .from(webhookEndpoints)
    .where(
      and(
        eq(webhookEndpoints.storeId, storeId),
        isNull(webhookEndpoints.disabledAt),
        arrayContains(webhookEndpoints.events, [type]),
      ),
    );
  if (endpoints.length === 0) return [];

  const eventIds: string[] = [];
  for (const object of objects) {
    const eventId = crypto.randomUUID();
    eventIds.push(eventId);
    await tx.insert(webhookEvents).select(
      tx
        .select({
          id: sql`${eventId}::uuid`.as("id"),
          storeId: stores.id,
          type: sql`${type}::skateshop.webhook_event_type`.as("type"),
          payload: eventPayloadSql(eventId, type, object).as("payload"),
          createdAt: sql`now()`.as("created_at"),
        })
        .from(stores)
        .where(eq(stores.id, storeId)),
    );
  }
  await tx.insert(webhookDeliveries).values(
    eventIds.flatMap((eventId) =>
      endpoints.map((endpoint) => ({
        storeId,
        endpointId: endpoint.id,
        eventId,
        maxAttempts: maxDeliveryAttempts,
      })),
    ),
  );
  return eventIds;
}

/** Queues a ping to one of a store's endpoints, enabled or not, with a single attempt. */
export async function queueTestWebhook(
  db: Database,
  storeId: string,
  endpointId: string,
) {
  return db.transaction(async (tx) => {
    const [endpoint] = await tx
      .select({ id: webhookEndpoints.id })
      .from(webhookEndpoints)
      .where(
        and(
          eq(webhookEndpoints.id, endpointId),
          eq(webhookEndpoints.storeId, storeId),
        ),
      );
    if (!endpoint) return null;

    const eventId = crypto.randomUUID();
    await tx.insert(webhookEvents).select(
      tx
        .select({
          id: sql`${eventId}::uuid`.as("id"),
          storeId: stores.id,
          type: sql`'ping'::skateshop.webhook_event_type`.as("type"),
          payload: eventPayloadSql(eventId, "ping", {
            object: "webhook_endpoint",
            id: endpointId,
          }).as("payload"),
          createdAt: sql`now()`.as("created_at"),
        })
        .from(stores)
        .where(eq(stores.id, storeId)),
    );
    const [delivery] = await tx
      .insert(webhookDeliveries)
      .values({ storeId, endpointId, eventId, maxAttempts: 1 })
      .returning({ id: webhookDeliveries.id });
    return delivery?.id ?? null;
  });
}

export interface WebhookEndpointInput {
  url: string;
  description: string | null;
  events: Exclude<WebhookEventType, "ping">[];
}

/** Adds an endpoint with a new secret, unless the store already has the most endpoints allowed. */
export async function createWebhookEndpoint(
  db: Database,
  storeId: string,
  input: WebhookEndpointInput,
): Promise<{ error: "limit" } | { id: string }> {
  return db.transaction(async (tx) => {
    await tx
      .select({ id: stores.id })
      .from(stores)
      .where(eq(stores.id, storeId))
      .for("update");
    const [existing] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(webhookEndpoints)
      .where(eq(webhookEndpoints.storeId, storeId));
    if ((existing?.count ?? 0) >= maxWebhookEndpoints) {
      return { error: "limit" as const };
    }
    const [created] = await tx
      .insert(webhookEndpoints)
      .values({
        storeId,
        url: input.url,
        description: input.description,
        events: [...new Set(input.events)],
        secret: createWebhookSecret(),
        apiVersion: webhookApiVersion,
      })
      .returning({ id: webhookEndpoints.id });
    if (!created) throw new Error("Could not add a webhook endpoint.");
    return { id: created.id };
  });
}

/** Changes an endpoint's URL, description and events. */
export async function updateWebhookEndpoint(
  db: Database,
  storeId: string,
  endpointId: string,
  input: WebhookEndpointInput,
) {
  const [updated] = await db
    .update(webhookEndpoints)
    .set({
      url: input.url,
      description: input.description,
      events: [...new Set(input.events)],
    })
    .where(
      and(
        eq(webhookEndpoints.id, endpointId),
        eq(webhookEndpoints.storeId, storeId),
      ),
    )
    .returning({ id: webhookEndpoints.id });
  return Boolean(updated);
}

/** Turns an endpoint on, clearing its failure count, or off at the owner's request. */
export async function setWebhookEndpointEnabled(
  db: Database,
  storeId: string,
  endpointId: string,
  isEnabled: boolean,
) {
  const [updated] = await db
    .update(webhookEndpoints)
    .set(
      isEnabled
        ? { disabledAt: null, disabledReason: null, consecutiveFailures: 0 }
        : { disabledAt: sql`now()`, disabledReason: "owner" },
    )
    .where(
      and(
        eq(webhookEndpoints.id, endpointId),
        eq(webhookEndpoints.storeId, storeId),
      ),
    )
    .returning({ id: webhookEndpoints.id });
  return Boolean(updated);
}

/** Replaces an endpoint's signing secret; deliveries already queued are signed with the new one. */
export async function rotateWebhookSecret(
  db: Database,
  storeId: string,
  endpointId: string,
) {
  const [updated] = await db
    .update(webhookEndpoints)
    .set({ secret: createWebhookSecret() })
    .where(
      and(
        eq(webhookEndpoints.id, endpointId),
        eq(webhookEndpoints.storeId, storeId),
      ),
    )
    .returning({ id: webhookEndpoints.id });
  return Boolean(updated);
}

/** Removes an endpoint with its deliveries. */
export async function deleteWebhookEndpoint(
  db: Database,
  storeId: string,
  endpointId: string,
) {
  const [deleted] = await db
    .delete(webhookEndpoints)
    .where(
      and(
        eq(webhookEndpoints.id, endpointId),
        eq(webhookEndpoints.storeId, storeId),
      ),
    )
    .returning({ id: webhookEndpoints.id });
  return Boolean(deleted);
}

const endpointFields = {
  id: webhookEndpoints.id,
  url: webhookEndpoints.url,
  description: webhookEndpoints.description,
  events: webhookEndpoints.events,
  apiVersion: webhookEndpoints.apiVersion,
  consecutiveFailures: webhookEndpoints.consecutiveFailures,
  disabledAt: webhookEndpoints.disabledAt,
  disabledReason: webhookEndpoints.disabledReason,
  createdAt: webhookEndpoints.createdAt,
};

/** Lists a store's endpoints, oldest first, without their secrets. */
export async function listWebhookEndpoints(db: Database, storeId: string) {
  return db
    .select(endpointFields)
    .from(webhookEndpoints)
    .where(eq(webhookEndpoints.storeId, storeId))
    .orderBy(asc(webhookEndpoints.createdAt), asc(webhookEndpoints.id));
}

/** Loads one of a store's endpoints with its secret, for its owner. */
export async function getWebhookEndpoint(
  db: Database,
  storeId: string,
  endpointId: string,
) {
  const [endpoint] = await db
    .select({ ...endpointFields, secret: webhookEndpoints.secret })
    .from(webhookEndpoints)
    .where(
      and(
        eq(webhookEndpoints.id, endpointId),
        eq(webhookEndpoints.storeId, storeId),
      ),
    );
  return endpoint ?? null;
}

/** Lists an endpoint's most recent deliveries with their event. */
export async function listWebhookDeliveries(
  db: Database,
  storeId: string,
  endpointId: string,
  limit = 50,
) {
  return db
    .select({
      id: webhookDeliveries.id,
      status: webhookDeliveries.status,
      attempts: webhookDeliveries.attempts,
      maxAttempts: webhookDeliveries.maxAttempts,
      nextAttemptAt: webhookDeliveries.nextAttemptAt,
      lastAttemptAt: webhookDeliveries.lastAttemptAt,
      lastStatusCode: webhookDeliveries.lastStatusCode,
      lastError: webhookDeliveries.lastError,
      lastResponseBody: webhookDeliveries.lastResponseBody,
      lastDurationMs: webhookDeliveries.lastDurationMs,
      deliveredAt: webhookDeliveries.deliveredAt,
      createdAt: webhookDeliveries.createdAt,
      eventType: webhookEvents.type,
      payload: webhookEvents.payload,
    })
    .from(webhookDeliveries)
    .innerJoin(
      webhookEvents,
      and(
        eq(webhookEvents.id, webhookDeliveries.eventId),
        eq(webhookEvents.storeId, webhookDeliveries.storeId),
      ),
    )
    .where(
      and(
        eq(webhookDeliveries.storeId, storeId),
        eq(webhookDeliveries.endpointId, endpointId),
      ),
    )
    .orderBy(desc(webhookDeliveries.createdAt), desc(webhookDeliveries.id))
    .limit(limit);
}

/** Sends a delivery again: a finished one from its first attempt, or a waiting one now instead of at its next retry. */
export async function resendWebhookDelivery(
  db: Database,
  storeId: string,
  deliveryId: string,
) {
  const [updated] = await db
    .update(webhookDeliveries)
    .set({
      status: "pending",
      attempts: sql`case when ${webhookDeliveries.status} = 'pending' then ${webhookDeliveries.attempts} else 0 end`,
      nextAttemptAt: sql`now()`,
      claimedAt: null,
    })
    .where(
      and(
        eq(webhookDeliveries.id, deliveryId),
        eq(webhookDeliveries.storeId, storeId),
        isUnclaimed(),
      ),
    )
    .returning({ id: webhookDeliveries.id });
  return Boolean(updated);
}

function isUnclaimed() {
  return or(
    isNull(webhookDeliveries.claimedAt),
    lt(
      webhookDeliveries.claimedAt,
      sql`now() - make_interval(secs => ${claimLeaseMs / 1000})`,
    ),
  );
}

export interface ClaimedDelivery {
  id: string;
  storeId: string;
  endpointId: string;
  url: string;
  secret: string;
  messageId: string;
  timestamp: number;
  body: string;
}

/** Claims due deliveries for sending, oldest first, so two senders never send the same attempt; a claim lapses after five minutes in case its sender dies. */
export async function claimDueWebhookDeliveries(
  db: Database,
  { limit = 25, deliveryIds }: { limit?: number; deliveryIds?: string[] } = {},
): Promise<ClaimedDelivery[]> {
  const due = db
    .select({ id: webhookDeliveries.id })
    .from(webhookDeliveries)
    .where(
      and(
        eq(webhookDeliveries.status, "pending"),
        sql`${webhookDeliveries.nextAttemptAt} <= now()`,
        isUnclaimed(),
        or(
          eq(webhookDeliveries.maxAttempts, 1),
          inArray(
            webhookDeliveries.endpointId,
            db
              .select({ id: webhookEndpoints.id })
              .from(webhookEndpoints)
              .where(isNull(webhookEndpoints.disabledAt)),
          ),
        ),
        deliveryIds ? inArray(webhookDeliveries.id, deliveryIds) : undefined,
      ),
    )
    .orderBy(
      asc(webhookDeliveries.attempts),
      asc(webhookDeliveries.nextAttemptAt),
    )
    .limit(limit)
    .for("update", { skipLocked: true });

  const claimed = await db
    .update(webhookDeliveries)
    .set({ claimedAt: sql`now()` })
    .where(inArray(webhookDeliveries.id, due))
    .returning({
      id: webhookDeliveries.id,
      storeId: webhookDeliveries.storeId,
      endpointId: webhookDeliveries.endpointId,
      eventId: webhookDeliveries.eventId,
    });
  if (claimed.length === 0) return [];

  const rows = await db
    .select({
      deliveryId: webhookDeliveries.id,
      url: webhookEndpoints.url,
      secret: webhookEndpoints.secret,
      payload: webhookEvents.payload,
    })
    .from(webhookDeliveries)
    .innerJoin(
      webhookEndpoints,
      and(
        eq(webhookEndpoints.id, webhookDeliveries.endpointId),
        eq(webhookEndpoints.storeId, webhookDeliveries.storeId),
      ),
    )
    .innerJoin(
      webhookEvents,
      and(
        eq(webhookEvents.id, webhookDeliveries.eventId),
        eq(webhookEvents.storeId, webhookDeliveries.storeId),
      ),
    )
    .where(
      inArray(
        webhookDeliveries.id,
        claimed.map((delivery) => delivery.id),
      ),
    );
  const byId = new Map(rows.map((row) => [row.deliveryId, row]));
  const timestamp = Math.floor(Date.now() / 1000);

  return claimed.flatMap((delivery) => {
    const row = byId.get(delivery.id);
    if (!row) return [];
    return [
      {
        id: delivery.id,
        storeId: delivery.storeId,
        endpointId: delivery.endpointId,
        url: row.url,
        secret: row.secret,
        messageId: String(row.payload.id),
        timestamp,
        body: JSON.stringify(row.payload),
      },
    ];
  });
}

export interface DeliveryAttempt {
  isSuccess: boolean;
  statusCode: number | null;
  error: string | null;
  responseBody: string | null;
  durationMs: number;
}

const maxStoredResponse = 1024;

/** Records one attempt: a success, a retry at the next backoff step, or a delivery that used up its attempts, turning its endpoint off after too many of those in a row. */
export async function recordWebhookAttempt(
  db: Database,
  deliveryId: string,
  attempt: DeliveryAttempt,
  random = Math.random(),
) {
  return db.transaction(async (tx) => {
    const [delivery] = await tx
      .select({
        id: webhookDeliveries.id,
        storeId: webhookDeliveries.storeId,
        endpointId: webhookDeliveries.endpointId,
        attempts: webhookDeliveries.attempts,
        maxAttempts: webhookDeliveries.maxAttempts,
        status: webhookDeliveries.status,
        eventId: webhookDeliveries.eventId,
      })
      .from(webhookDeliveries)
      .where(eq(webhookDeliveries.id, deliveryId))
      .for("update");
    if (!delivery || delivery.status !== "pending") return null;
    const [event] = await tx
      .select({ type: webhookEvents.type })
      .from(webhookEvents)
      .where(
        and(
          eq(webhookEvents.id, delivery.eventId),
          eq(webhookEvents.storeId, delivery.storeId),
        ),
      );

    const attempts = Math.min(delivery.attempts + 1, delivery.maxAttempts);
    const isExhausted = !attempt.isSuccess && attempts >= delivery.maxAttempts;
    const status = attempt.isSuccess
      ? "succeeded"
      : isExhausted
        ? "failed"
        : "pending";
    await tx
      .update(webhookDeliveries)
      .set({
        status,
        attempts,
        claimedAt: null,
        lastAttemptAt: sql`now()`,
        lastStatusCode: attempt.statusCode,
        lastError: attempt.error?.slice(0, maxStoredResponse) ?? null,
        lastResponseBody:
          attempt.responseBody?.slice(0, maxStoredResponse) ?? null,
        lastDurationMs: Math.round(attempt.durationMs),
        deliveredAt: attempt.isSuccess ? sql`now()` : null,
        nextAttemptAt:
          status === "pending"
            ? sql`now() + make_interval(secs => ${getRetryDelaySeconds(attempts, random)})`
            : sql`now()`,
      })
      .where(eq(webhookDeliveries.id, deliveryId));

    const endpointFilter = and(
      eq(webhookEndpoints.id, delivery.endpointId),
      eq(webhookEndpoints.storeId, delivery.storeId),
    );
    if (attempt.isSuccess) {
      await tx
        .update(webhookEndpoints)
        .set({ consecutiveFailures: 0 })
        .where(endpointFilter);
    } else if (isExhausted && event?.type !== "ping") {
      await tx
        .update(webhookEndpoints)
        .set({
          consecutiveFailures: sql`${webhookEndpoints.consecutiveFailures} + 1`,
          disabledAt: sql`case when ${webhookEndpoints.consecutiveFailures} + 1 >= ${endpointFailureLimit} then coalesce(${webhookEndpoints.disabledAt}, now()) else ${webhookEndpoints.disabledAt} end`,
          disabledReason: sql`case when ${webhookEndpoints.consecutiveFailures} + 1 >= ${endpointFailureLimit} then coalesce(${webhookEndpoints.disabledReason}, 'failing') else ${webhookEndpoints.disabledReason} end`,
        })
        .where(endpointFilter);
    }
    return status;
  });
}

/** Deletes events, with their deliveries, older than the retention window, and gives back how many went. */
export async function deleteOldWebhookEvents(db: Database) {
  const deleted = await db
    .delete(webhookEvents)
    .where(
      lt(
        webhookEvents.createdAt,
        sql`now() - make_interval(days => ${retentionDays})`,
      ),
    )
    .returning({ id: webhookEvents.id });
  return deleted.length;
}
