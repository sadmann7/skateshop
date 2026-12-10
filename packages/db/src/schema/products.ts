import { type SQL, sql } from "drizzle-orm";
import {
  check,
  customType,
  foreignKey,
  index,
  integer,
  jsonb,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { id, timestamps } from "./columns.ts";
import { skateshop } from "./pg-schema.ts";
import { searchConfig } from "./search-config.ts";
import { stores } from "./stores.ts";

export const productStatus = skateshop.enum("product_status", [
  "draft",
  "active",
  "archived",
]);

export const products = skateshop.table(
  "products",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    status: productStatus().notNull().default("draft"),
    ...timestamps,
  },
  (table) => [index().on(table.storeId), unique().on(table.id, table.storeId)],
);

const tsvector = customType<{ data: string }>({
  dataType: () => "tsvector",
});

export const productTranslations = skateshop.table(
  "product_translations",
  {
    productId: uuid().notNull(),
    storeId: uuid().notNull(),
    locale: text().notNull(),
    name: text().notNull(),
    description: text(),
    slug: text().notNull(),
    seoTitle: text(),
    seoDescription: text(),
    // Stemmed in the locale's language for whole words, and unstemmed so a
    // partial word still matches as a prefix.
    searchDocument: tsvector()
      .notNull()
      .generatedAlwaysAs(
        (): SQL =>
          sql`setweight(to_tsvector(${searchConfig(sql.raw('"locale"'))}, "name"), 'A') || setweight(to_tsvector(${searchConfig(sql.raw('"locale"'))}, coalesce("description", '')), 'B') || setweight(to_tsvector('simple', "name"), 'A') || setweight(to_tsvector('simple', coalesce("description", '')), 'B')`,
      ),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.productId, table.locale] }),
    index().using("gin", table.searchDocument),
    index("product_translations_name_trgm_index").using(
      "gin",
      table.name.op("gin_trgm_ops"),
    ),
    foreignKey({
      name: "product_translations_product_fk",
      columns: [table.productId, table.storeId],
      foreignColumns: [products.id, products.storeId],
    }).onDelete("cascade"),
    // Migration 0003 also keeps each slug to one product per store, across locales.
    unique().on(table.storeId, table.locale, table.slug),
    check(
      "product_translations_slug_format",
      sql`${table.slug} ~ '^[^/?#%[:space:]]+$' and ${table.slug} not in ('.', '..', 'checkout', 'cart', 'collections', 'search')`,
    ),
  ],
);

export const variants = skateshop.table(
  "variants",
  {
    id: id(),
    productId: uuid().notNull(),
    storeId: uuid().notNull(),
    name: text().notNull(),
    options: jsonb().$type<Record<string, string>>().notNull().default({}),
    sku: text(),
    price: integer().notNull(),
    inventory: integer().notNull().default(0),
    position: integer().notNull().default(0),
    ...timestamps,
  },
  (table) => [
    index().on(table.productId),
    unique().on(table.id, table.storeId),
    foreignKey({
      name: "variants_product_fk",
      columns: [table.productId, table.storeId],
      foreignColumns: [products.id, products.storeId],
    }).onDelete("cascade"),
    uniqueIndex()
      .on(table.storeId, table.sku)
      .where(sql`${table.sku} is not null`),
    check("variants_price_non_negative", sql`${table.price} >= 0`),
    check("variants_inventory_non_negative", sql`${table.inventory} >= 0`),
  ],
);

export const variantTranslations = skateshop.table(
  "variant_translations",
  {
    variantId: uuid().notNull(),
    storeId: uuid().notNull(),
    locale: text().notNull(),
    name: text().notNull(),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.variantId, table.locale] }),
    foreignKey({
      name: "variant_translations_variant_fk",
      columns: [table.variantId, table.storeId],
      foreignColumns: [variants.id, variants.storeId],
    }).onDelete("cascade"),
  ],
);

export const productOptions = skateshop.table(
  "product_options",
  {
    id: id(),
    productId: uuid().notNull(),
    storeId: uuid().notNull(),
    name: text().notNull(),
    position: integer().notNull().default(0),
    ...timestamps,
  },
  (table) => [
    index().on(table.productId),
    unique().on(table.id, table.storeId),
    foreignKey({
      name: "product_options_product_fk",
      columns: [table.productId, table.storeId],
      foreignColumns: [products.id, products.storeId],
    }).onDelete("cascade"),
  ],
);

export const productOptionTranslations = skateshop.table(
  "product_option_translations",
  {
    optionId: uuid().notNull(),
    storeId: uuid().notNull(),
    locale: text().notNull(),
    name: text().notNull(),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.optionId, table.locale] }),
    foreignKey({
      name: "product_option_translations_option_fk",
      columns: [table.optionId, table.storeId],
      foreignColumns: [productOptions.id, productOptions.storeId],
    }).onDelete("cascade"),
  ],
);

export const productOptionValues = skateshop.table(
  "product_option_values",
  {
    id: id(),
    optionId: uuid().notNull(),
    storeId: uuid().notNull(),
    value: text().notNull(),
    position: integer().notNull().default(0),
    ...timestamps,
  },
  (table) => [
    index().on(table.optionId),
    unique().on(table.id, table.storeId),
    foreignKey({
      name: "product_option_values_option_fk",
      columns: [table.optionId, table.storeId],
      foreignColumns: [productOptions.id, productOptions.storeId],
    }).onDelete("cascade"),
  ],
);

export const productOptionValueTranslations = skateshop.table(
  "product_option_value_translations",
  {
    valueId: uuid().notNull(),
    storeId: uuid().notNull(),
    locale: text().notNull(),
    value: text().notNull(),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.valueId, table.locale] }),
    foreignKey({
      name: "product_option_value_translations_value_fk",
      columns: [table.valueId, table.storeId],
      foreignColumns: [productOptionValues.id, productOptionValues.storeId],
    }).onDelete("cascade"),
  ],
);

export const variantOptionValues = skateshop.table(
  "variant_option_values",
  {
    variantId: uuid().notNull(),
    valueId: uuid().notNull(),
    storeId: uuid().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.variantId, table.valueId] }),
    index().on(table.valueId),
    foreignKey({
      name: "variant_option_values_variant_fk",
      columns: [table.variantId, table.storeId],
      foreignColumns: [variants.id, variants.storeId],
    }).onDelete("cascade"),
    foreignKey({
      name: "variant_option_values_value_fk",
      columns: [table.valueId, table.storeId],
      foreignColumns: [productOptionValues.id, productOptionValues.storeId],
    }).onDelete("cascade"),
  ],
);

export const productImages = skateshop.table(
  "product_images",
  {
    id: id(),
    productId: uuid().notNull(),
    storeId: uuid().notNull(),
    key: text().notNull().unique(),
    url: text().notNull(),
    alt: text(),
    position: integer().notNull().default(0),
    width: integer(),
    height: integer(),
    ...timestamps,
  },
  (table) => [
    index().on(table.productId, table.position),
    foreignKey({
      name: "product_images_product_fk",
      columns: [table.productId, table.storeId],
      foreignColumns: [products.id, products.storeId],
    }).onDelete("cascade"),
    check(
      "product_images_size_positive",
      sql`${table.width} > 0 and ${table.height} > 0`,
    ),
  ],
);

export type Product = typeof products.$inferSelect;
export type ProductTranslation = typeof productTranslations.$inferSelect;
export type Variant = typeof variants.$inferSelect;
export type VariantTranslation = typeof variantTranslations.$inferSelect;
export type ProductOption = typeof productOptions.$inferSelect;
export type ProductOptionValue = typeof productOptionValues.$inferSelect;
export type ProductImage = typeof productImages.$inferSelect;
