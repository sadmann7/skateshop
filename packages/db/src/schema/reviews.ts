import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { id, timestamps } from "./columns.ts";
import { orders } from "./orders.ts";
import { skateshop } from "./pg-schema.ts";
import { products } from "./products.ts";

export const productReviews = skateshop.table(
  "product_reviews",
  {
    id: id(),
    storeId: uuid().notNull(),
    productId: uuid().notNull(),
    orderId: uuid().notNull(),
    rating: integer().notNull(),
    body: text(),
    authorName: text().notNull(),
    locale: text().notNull(),
    hiddenAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    unique().on(table.orderId, table.productId),
    index().on(table.storeId, table.createdAt.desc()),
    index("product_reviews_visible_index")
      .on(table.storeId, table.productId, table.createdAt.desc())
      .where(sql`${table.hiddenAt} is null`),
    foreignKey({
      name: "product_reviews_product_fk",
      columns: [table.productId, table.storeId],
      foreignColumns: [products.id, products.storeId],
    }).onDelete("cascade"),
    foreignKey({
      name: "product_reviews_order_fk",
      columns: [table.orderId, table.storeId],
      foreignColumns: [orders.id, orders.storeId],
    }).onDelete("cascade"),
    check("product_reviews_rating_range", sql`${table.rating} between 1 and 5`),
    check(
      "product_reviews_body_length",
      sql`${table.body} is null or length(${table.body}) between 1 and 2000`,
    ),
    check(
      "product_reviews_author_name_length",
      sql`length(${table.authorName}) between 1 and 60`,
    ),
  ],
);

export type ProductReview = typeof productReviews.$inferSelect;
