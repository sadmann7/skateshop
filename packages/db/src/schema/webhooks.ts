import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { id, timestamps } from "./columns.ts";
import { skateshop } from "./pg-schema.ts";
import { stores } from "./stores.ts";

export const webhookEventType = skateshop.enum("webhook_event_type", [
  "order.paid",
  "order.shipped",
  "order.refunded",
  "product.created",
  "product.updated",
  "inventory.updated",
  "ping",
]);

export type WebhookEventType = (typeof webhookEventType.enumValues)[number];

export const webhookEndpointDisabledReason = skateshop.enum(
  "webhook_endpoint_disabled_reason",
  ["owner", "failing"],
);

export const webhookEndpoints = skateshop.table(
  "webhook_endpoints",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    url: text().notNull(),
    description: text(),
    secret: text().notNull(),
    events: webhookEventType().array().notNull(),
    apiVersion: text().notNull().default("v1"),
    consecutiveFailures: integer().notNull().default(0),
    disabledAt: timestamp({ withTimezone: true }),
    disabledReason: webhookEndpointDisabledReason(),
    ...timestamps,
  },
  (table) => [
    index().on(table.storeId, table.createdAt),
    unique().on(table.id, table.storeId),
    check(
      "webhook_endpoints_url_length",
      sql`length(${table.url}) between 1 and 2048`,
    ),
    check(
      "webhook_endpoints_disabled_reason",
      sql`(${table.disabledAt} is null) = (${table.disabledReason} is null)`,
    ),
  ],
);

export const webhookEvents = skateshop.table(
  "webhook_events",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    type: webhookEventType().notNull(),
    payload: jsonb().$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.createdAt),
    unique().on(table.id, table.storeId),
  ],
);

export const webhookDeliveryStatus = skateshop.enum("webhook_delivery_status", [
  "pending",
  "succeeded",
  "failed",
]);

export const webhookDeliveries = skateshop.table(
  "webhook_deliveries",
  {
    id: id(),
    storeId: uuid().notNull(),
    endpointId: uuid().notNull(),
    eventId: uuid().notNull(),
    status: webhookDeliveryStatus().notNull().default("pending"),
    attempts: integer().notNull().default(0),
    maxAttempts: integer().notNull(),
    nextAttemptAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    claimedAt: timestamp({ withTimezone: true }),
    lastAttemptAt: timestamp({ withTimezone: true }),
    lastStatusCode: integer(),
    lastError: text(),
    lastResponseBody: text(),
    lastDurationMs: integer(),
    deliveredAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("webhook_deliveries_due_index")
      .on(table.nextAttemptAt)
      .where(sql`${table.status} = 'pending'`),
    index().on(table.endpointId, table.createdAt.desc()),
    index().on(table.eventId),
    foreignKey({
      name: "webhook_deliveries_endpoint_fk",
      columns: [table.endpointId, table.storeId],
      foreignColumns: [webhookEndpoints.id, webhookEndpoints.storeId],
    }).onDelete("cascade"),
    foreignKey({
      name: "webhook_deliveries_event_fk",
      columns: [table.eventId, table.storeId],
      foreignColumns: [webhookEvents.id, webhookEvents.storeId],
    }).onDelete("cascade"),
    check(
      "webhook_deliveries_attempts_range",
      sql`${table.attempts} between 0 and ${table.maxAttempts}`,
    ),
  ],
);
