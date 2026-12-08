import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { id, timestamps } from "./columns.ts";
import { skateshop } from "./pg-schema.ts";
import { stores } from "./stores.ts";

export const storeDomains = skateshop.table(
  "store_domains",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    hostname: text().notNull(),
    verifiedAt: timestamp({ withTimezone: true }),
    verifyRequestedAt: timestamp({ withTimezone: true }),
    removedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index().on(table.storeId, table.createdAt),
    unique().on(table.id, table.storeId),
    uniqueIndex("store_domains_hostname_active")
      .on(table.hostname)
      .where(sql`${table.removedAt} is null`),
    uniqueIndex("store_domains_store_active")
      .on(table.storeId)
      .where(sql`${table.removedAt} is null`),
    check(
      "store_domains_hostname_format",
      sql`length(${table.hostname}) <= 253 and ${table.hostname} ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$'`,
    ),
  ],
);

export const storeDomainVerifications = skateshop.table(
  "store_domain_verifications",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    domainId: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.createdAt),
    foreignKey({
      name: "store_domain_verifications_domain_fk",
      columns: [table.domainId, table.storeId],
      foreignColumns: [storeDomains.id, storeDomains.storeId],
    }).onDelete("cascade"),
  ],
);

export type StoreDomain = typeof storeDomains.$inferSelect;
