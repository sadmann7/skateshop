import { index, integer, text, timestamp } from "drizzle-orm/pg-core";

import { skateshop } from "./pg-schema.ts";

export const rateLimits = skateshop.table(
  "rate_limits",
  {
    key: text().primaryKey(),
    count: integer().notNull(),
    resetAt: timestamp({ withTimezone: true }).notNull(),
  },
  (table) => [index().on(table.resetAt)],
);
