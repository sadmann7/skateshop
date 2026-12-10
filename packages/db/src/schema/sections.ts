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

import { id, timestamps } from "./columns.ts";
import { skateshop } from "./pg-schema.ts";
import { stores } from "./stores.ts";

export const storeSectionKinds = [
  "announcement_bar",
  "cover",
  "featured_products",
  "product_grid",
  "image_with_text",
  "rich_text",
  "latest_posts",
] as const;

export const storeSectionKind = skateshop.enum(
  "store_section_kind",
  storeSectionKinds,
);

export const storeSections = skateshop.table(
  "store_sections",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    kind: storeSectionKind().notNull(),
    position: integer().notNull().default(0),
    isHidden: boolean().notNull().default(false),
    settings: jsonb()
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    ...timestamps,
  },
  (table) => [
    index().on(table.storeId, table.position),
    unique().on(table.id, table.storeId),
    check("store_sections_position_non_negative", sql`${table.position} >= 0`),
  ],
);

export const storeSectionTranslations = skateshop.table(
  "store_section_translations",
  {
    sectionId: uuid().notNull(),
    storeId: uuid().notNull(),
    locale: text().notNull(),
    content: jsonb()
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.sectionId, table.locale] }),
    index().on(table.storeId),
    foreignKey({
      name: "store_section_translations_section_fk",
      columns: [table.sectionId, table.storeId],
      foreignColumns: [storeSections.id, storeSections.storeId],
    }).onDelete("cascade"),
  ],
);

export type StoreSectionKind = (typeof storeSectionKinds)[number];
export type StoreSectionRow = typeof storeSections.$inferSelect;
export type NewStoreSectionRow = typeof storeSections.$inferInsert;
export type StoreSectionTranslationRow =
  typeof storeSectionTranslations.$inferSelect;
