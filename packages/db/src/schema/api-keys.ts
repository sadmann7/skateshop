import { sql } from "drizzle-orm";
import { check, index, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { id } from "./columns.ts";
import { skateshop } from "./pg-schema.ts";
import { stores } from "./stores.ts";
import { users } from "./users.ts";

export const apiKeyScope = skateshop.enum("api_key_scope", [
  "products:read",
  "products:write",
  "orders:read",
  "orders:write",
]);

export type ApiKeyScope = (typeof apiKeyScope.enumValues)[number];

export const apiKeys = skateshop.table(
  "api_keys",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    name: text().notNull(),
    hint: text().notNull(),
    hash: text().notNull().unique(),
    scopes: apiKeyScope().array().notNull(),
    createdBy: text().references(() => users.id, { onDelete: "set null" }),
    lastUsedAt: timestamp({ withTimezone: true }),
    revokedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.storeId, table.createdAt.desc()),
    check("api_keys_name_length", sql`length(${table.name}) between 1 and 60`),
    check("api_keys_scopes_present", sql`cardinality(${table.scopes}) > 0`),
  ],
);
