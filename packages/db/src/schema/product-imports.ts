import { primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { skateshop } from "./pg-schema.ts";
import { stores } from "./stores.ts";

export const productImportItems = skateshop.table(
  "product_import_items",
  {
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    fileHash: text().notNull(),
    handle: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.storeId, table.fileHash, table.handle] }),
  ],
);
