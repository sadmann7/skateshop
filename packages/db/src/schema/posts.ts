import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { id, timestamps } from "./columns.ts";
import { skateshop } from "./pg-schema.ts";
import { stores } from "./stores.ts";

export const storePostStatus = skateshop.enum("store_post_status", [
  "draft",
  "published",
]);

export const storePosts = skateshop.table(
  "store_posts",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    status: storePostStatus().notNull().default("draft"),
    publishedAt: timestamp({ withTimezone: true }),
    coverImageUrl: text(),
    coverImageKey: text(),
    authorName: text(),
    tags: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    ...timestamps,
  },
  (table) => [
    unique().on(table.id, table.storeId),
    index().on(table.storeId, table.status, table.publishedAt.desc()),
    index().using("gin", table.tags),
    check(
      "store_posts_published_at_required",
      sql`${table.status} <> 'published' or ${table.publishedAt} is not null`,
    ),
  ],
);

export const storePostTranslations = skateshop.table(
  "store_post_translations",
  {
    postId: uuid().notNull(),
    storeId: uuid().notNull(),
    locale: text().notNull(),
    title: text().notNull(),
    slug: text().notNull(),
    excerpt: text().notNull().default(""),
    body: text().notNull().default(""),
    coverImageAlt: text().notNull().default(""),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.postId, table.locale] }),
    foreignKey({
      name: "store_post_translations_post_fk",
      columns: [table.postId, table.storeId],
      foreignColumns: [storePosts.id, storePosts.storeId],
    }).onDelete("cascade"),
    unique().on(table.storeId, table.locale, table.slug),
    check(
      "store_post_translations_slug_format",
      sql`${table.slug} ~ '^[^/?#%[:space:]]+$' and ${table.slug} not in ('.', '..')`,
    ),
  ],
);

export type StorePost = typeof storePosts.$inferSelect;
export type StorePostStatus = (typeof storePostStatus.enumValues)[number];
export type StorePostTranslation = typeof storePostTranslations.$inferSelect;
