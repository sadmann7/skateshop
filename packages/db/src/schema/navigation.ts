import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  primaryKey,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { collections } from "./collections.ts";
import { id, timestamps } from "./columns.ts";
import { skateshop } from "./pg-schema.ts";
import { products } from "./products.ts";
import { stores } from "./stores.ts";

export const storeLinkPlacement = skateshop.enum("store_link_placement", [
  "header",
  "footer",
  "social",
]);

export const storeLinkTargetKind = skateshop.enum("store_link_target_kind", [
  "page",
  "product",
  "collection",
  "path",
  "url",
]);

export const storePageKind = skateshop.enum("store_page_kind", [
  "terms",
  "privacy",
  "refund",
  "shipping",
]);

export const storePages = skateshop.table(
  "store_pages",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    kind: storePageKind(),
    isVisible: boolean().notNull().default(true),
    position: integer().notNull().default(0),
    ...timestamps,
  },
  (table) => [
    index().on(table.storeId, table.position),
    unique().on(table.id, table.storeId),
    unique().on(table.storeId, table.kind),
  ],
);

export const storePageTranslations = skateshop.table(
  "store_page_translations",
  {
    pageId: uuid().notNull(),
    storeId: uuid().notNull(),
    locale: text().notNull(),
    title: text().notNull(),
    slug: text().notNull(),
    body: text().notNull().default(""),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.pageId, table.locale] }),
    foreignKey({
      name: "store_page_translations_page_fk",
      columns: [table.pageId, table.storeId],
      foreignColumns: [storePages.id, storePages.storeId],
    }).onDelete("cascade"),
    unique().on(table.storeId, table.locale, table.slug),
    check(
      "store_page_translations_slug_format",
      sql`${table.slug} ~ '^[^/?#%[:space:]]+$' and ${table.slug} not in ('.', '..')`,
    ),
  ],
);

export const storeLinks = skateshop.table(
  "store_links",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    placement: storeLinkPlacement().notNull(),
    groupName: text(),
    groupLabels: jsonb().$type<Record<string, string>>(),
    groupPosition: integer().notNull().default(0),
    position: integer().notNull().default(0),
    label: text().notNull(),
    labels: jsonb().$type<Record<string, string>>(),
    targetKind: storeLinkTargetKind().notNull(),
    pageId: uuid(),
    productId: uuid(),
    collectionId: uuid(),
    url: text(),
    isVisible: boolean().notNull().default(true),
    ...timestamps,
  },
  (table) => [
    index().on(
      table.storeId,
      table.placement,
      table.groupPosition,
      table.position,
    ),
    index().on(table.pageId),
    index().on(table.productId),
    index().on(table.collectionId),
    foreignKey({
      name: "store_links_page_fk",
      columns: [table.pageId, table.storeId],
      foreignColumns: [storePages.id, storePages.storeId],
    }).onDelete("cascade"),
    foreignKey({
      name: "store_links_product_fk",
      columns: [table.productId, table.storeId],
      foreignColumns: [products.id, products.storeId],
    }).onDelete("cascade"),
    foreignKey({
      name: "store_links_collection_fk",
      columns: [table.collectionId, table.storeId],
      foreignColumns: [collections.id, collections.storeId],
    }).onDelete("cascade"),
    check(
      "store_links_target_valid",
      sql`(
        (${table.targetKind} = 'page' and ${table.pageId} is not null and ${table.productId} is null and ${table.collectionId} is null and ${table.url} is null)
        or (${table.targetKind} = 'product' and ${table.productId} is not null and ${table.pageId} is null and ${table.collectionId} is null and ${table.url} is null)
        or (${table.targetKind} = 'collection' and ${table.collectionId} is not null and ${table.pageId} is null and ${table.productId} is null and ${table.url} is null)
        or (${table.targetKind} = 'path' and ${table.url} is not null and ${table.url} ~ '^/' and ${table.url} !~ '^//' and ${table.pageId} is null and ${table.productId} is null and ${table.collectionId} is null)
        or (${table.targetKind} = 'url' and ${table.url} is not null and ${table.url} ~* '^https://' and ${table.pageId} is null and ${table.productId} is null and ${table.collectionId} is null)
      )`,
    ),
    check(
      "store_links_position_non_negative",
      sql`${table.position} >= 0 and ${table.groupPosition} >= 0`,
    ),
  ],
);

export type StorePage = typeof storePages.$inferSelect;
export type StorePageKind = (typeof storePageKind.enumValues)[number];
export type StorePageTranslation = typeof storePageTranslations.$inferSelect;
export type StoreLink = typeof storeLinks.$inferSelect;
export type StoreLinkPlacement = (typeof storeLinkPlacement.enumValues)[number];
export type StoreLinkTargetKind =
  (typeof storeLinkTargetKind.enumValues)[number];
