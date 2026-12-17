import { sql } from "drizzle-orm";
import {
  check,
  index,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { id, timestamps } from "./columns.ts";
import { skateshop } from "./pg-schema.ts";
import { stores } from "./stores.ts";
import { users } from "./users.ts";

export const storeMemberRole = skateshop.enum("store_member_role", [
  "admin",
  "staff",
]);

export const storeMembers = skateshop.table(
  "store_members",
  {
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: storeMemberRole().notNull(),
    invitedBy: text().references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.storeId, table.userId] }),
    index().on(table.userId),
  ],
);

export const storeInvites = skateshop.table(
  "store_invites",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    email: text().notNull(),
    role: storeMemberRole().notNull(),
    tokenHash: text().notNull().unique(),
    invitedBy: text().references(() => users.id, { onDelete: "set null" }),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    acceptedAt: timestamp({ withTimezone: true }),
    acceptedBy: text().references(() => users.id, { onDelete: "set null" }),
    revokedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("store_invites_open_email_unique")
      .on(table.storeId, table.email)
      .where(sql`${table.acceptedAt} is null and ${table.revokedAt} is null`),
    check(
      "store_invites_email_format",
      sql`${table.email} = lower(${table.email}) and length(${table.email}) between 3 and 254`,
    ),
  ],
);

export type StoreMember = typeof storeMembers.$inferSelect;
export type StoreInvite = typeof storeInvites.$inferSelect;
