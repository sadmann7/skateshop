import { text, timestamp } from "drizzle-orm/pg-core";

import { timestamps } from "./columns.ts";
import { skateshop } from "./pg-schema.ts";

export const users = skateshop.table("users", {
  id: text().primaryKey(),
  email: text(),
  name: text(),
  imageUrl: text(),
  clerkUpdatedAt: timestamp({ withTimezone: true }),
  deletedAt: timestamp({ withTimezone: true }),
  ...timestamps,
});

export type User = typeof users.$inferSelect;
