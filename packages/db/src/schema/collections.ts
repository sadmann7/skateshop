import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { id, timestamps } from "./columns.ts";
import { skateshop } from "./pg-schema.ts";
import { products } from "./products.ts";
import { stores } from "./stores.ts";

export const collections = skateshop.table(
  "collections",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    position: integer().notNull().default(0),
    ...timestamps,
  },
  (table) => [
    index().on(table.storeId, table.position),
    unique().on(table.id, table.storeId),
  ],
);

export const collectionTranslations = skateshop.table(
  "collection_translations",
  {
    collectionId: uuid().notNull(),
    storeId: uuid().notNull(),
    locale: text().notNull(),
    name: text().notNull(),
    description: text(),
    slug: text().notNull(),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.collectionId, table.locale] }),
    foreignKey({
      name: "collection_translations_collection_fk",
      columns: [table.collectionId, table.storeId],
      foreignColumns: [collections.id, collections.storeId],
    }).onDelete("cascade"),
    // Migration 0015 also keeps each slug to one collection per store, across locales.
    unique().on(table.storeId, table.locale, table.slug),
    check(
      "collection_translations_slug_format",
      sql`${table.slug} ~ '^[^/?#%[:space:]]+$' and ${table.slug} not in ('.', '..')`,
    ),
  ],
);

export const productCollections = skateshop.table(
  "product_collections",
  {
    collectionId: uuid().notNull(),
    productId: uuid().notNull(),
    storeId: uuid().notNull(),
    position: integer().notNull().default(0),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.collectionId, table.productId] }),
    index().on(table.productId),
    index().on(table.collectionId, table.position),
    foreignKey({
      name: "product_collections_collection_fk",
      columns: [table.collectionId, table.storeId],
      foreignColumns: [collections.id, collections.storeId],
    }).onDelete("cascade"),
    foreignKey({
      name: "product_collections_product_fk",
      columns: [table.productId, table.storeId],
      foreignColumns: [products.id, products.storeId],
    }).onDelete("cascade"),
  ],
);

export type Collection = typeof collections.$inferSelect;
export type CollectionTranslation = typeof collectionTranslations.$inferSelect;
export type ProductCollection = typeof productCollections.$inferSelect;
