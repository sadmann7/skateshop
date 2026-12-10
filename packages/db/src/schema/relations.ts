import { relations } from "drizzle-orm";

import {
  collections,
  collectionTranslations,
  productCollections,
} from "./collections.ts";
import { storeDomains } from "./domains.ts";
import { storeLinks, storePages, storePageTranslations } from "./navigation.ts";
import { orderItems, orders } from "./orders.ts";
import { storePosts, storePostTranslations } from "./posts.ts";
import {
  productImages,
  productOptions,
  productOptionTranslations,
  productOptionValues,
  productOptionValueTranslations,
  products,
  productTranslations,
  variantOptionValues,
  variants,
  variantTranslations,
} from "./products.ts";
import { storeSections, storeSectionTranslations } from "./sections.ts";
import { stores } from "./stores.ts";
import { users } from "./users.ts";

export const usersRelations = relations(users, ({ many }) => ({
  stores: many(stores),
}));

export const storesRelations = relations(stores, ({ one, many }) => ({
  owner: one(users, { fields: [stores.ownerId], references: [users.id] }),
  products: many(products),
  collections: many(collections),
  orders: many(orders),
  domains: many(storeDomains),
  pages: many(storePages),
  posts: many(storePosts),
  links: many(storeLinks),
  sections: many(storeSections),
}));

export const storeDomainsRelations = relations(storeDomains, ({ one }) => ({
  store: one(stores, {
    fields: [storeDomains.storeId],
    references: [stores.id],
  }),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  store: one(stores, { fields: [products.storeId], references: [stores.id] }),
  translations: many(productTranslations),
  variants: many(variants),
  images: many(productImages),
  options: many(productOptions),
  collections: many(productCollections),
}));

export const productTranslationsRelations = relations(
  productTranslations,
  ({ one }) => ({
    product: one(products, {
      fields: [productTranslations.productId],
      references: [products.id],
    }),
  }),
);

export const variantsRelations = relations(variants, ({ one, many }) => ({
  product: one(products, {
    fields: [variants.productId],
    references: [products.id],
  }),
  translations: many(variantTranslations),
  optionValues: many(variantOptionValues),
}));

export const variantTranslationsRelations = relations(
  variantTranslations,
  ({ one }) => ({
    variant: one(variants, {
      fields: [variantTranslations.variantId],
      references: [variants.id],
    }),
  }),
);

export const productOptionsRelations = relations(
  productOptions,
  ({ one, many }) => ({
    product: one(products, {
      fields: [productOptions.productId],
      references: [products.id],
    }),
    translations: many(productOptionTranslations),
    values: many(productOptionValues),
  }),
);

export const productOptionTranslationsRelations = relations(
  productOptionTranslations,
  ({ one }) => ({
    option: one(productOptions, {
      fields: [productOptionTranslations.optionId],
      references: [productOptions.id],
    }),
  }),
);

export const productOptionValuesRelations = relations(
  productOptionValues,
  ({ one, many }) => ({
    option: one(productOptions, {
      fields: [productOptionValues.optionId],
      references: [productOptions.id],
    }),
    translations: many(productOptionValueTranslations),
    variants: many(variantOptionValues),
  }),
);

export const productOptionValueTranslationsRelations = relations(
  productOptionValueTranslations,
  ({ one }) => ({
    value: one(productOptionValues, {
      fields: [productOptionValueTranslations.valueId],
      references: [productOptionValues.id],
    }),
  }),
);

export const variantOptionValuesRelations = relations(
  variantOptionValues,
  ({ one }) => ({
    variant: one(variants, {
      fields: [variantOptionValues.variantId],
      references: [variants.id],
    }),
    value: one(productOptionValues, {
      fields: [variantOptionValues.valueId],
      references: [productOptionValues.id],
    }),
  }),
);

export const productImagesRelations = relations(productImages, ({ one }) => ({
  product: one(products, {
    fields: [productImages.productId],
    references: [products.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  store: one(stores, { fields: [orders.storeId], references: [stores.id] }),
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  variant: one(variants, {
    fields: [orderItems.variantId],
    references: [variants.id],
  }),
}));

export const collectionsRelations = relations(collections, ({ one, many }) => ({
  store: one(stores, {
    fields: [collections.storeId],
    references: [stores.id],
  }),
  translations: many(collectionTranslations),
  products: many(productCollections),
}));

export const collectionTranslationsRelations = relations(
  collectionTranslations,
  ({ one }) => ({
    collection: one(collections, {
      fields: [collectionTranslations.collectionId],
      references: [collections.id],
    }),
  }),
);

export const productCollectionsRelations = relations(
  productCollections,
  ({ one }) => ({
    collection: one(collections, {
      fields: [productCollections.collectionId],
      references: [collections.id],
    }),
    product: one(products, {
      fields: [productCollections.productId],
      references: [products.id],
    }),
  }),
);

export const storePagesRelations = relations(storePages, ({ one, many }) => ({
  store: one(stores, {
    fields: [storePages.storeId],
    references: [stores.id],
  }),
  translations: many(storePageTranslations),
  links: many(storeLinks),
}));

export const storePageTranslationsRelations = relations(
  storePageTranslations,
  ({ one }) => ({
    page: one(storePages, {
      fields: [storePageTranslations.pageId],
      references: [storePages.id],
    }),
  }),
);

export const storePostsRelations = relations(storePosts, ({ one, many }) => ({
  store: one(stores, {
    fields: [storePosts.storeId],
    references: [stores.id],
  }),
  translations: many(storePostTranslations),
}));

export const storePostTranslationsRelations = relations(
  storePostTranslations,
  ({ one }) => ({
    post: one(storePosts, {
      fields: [storePostTranslations.postId],
      references: [storePosts.id],
    }),
  }),
);

export const storeLinksRelations = relations(storeLinks, ({ one }) => ({
  store: one(stores, {
    fields: [storeLinks.storeId],
    references: [stores.id],
  }),
  page: one(storePages, {
    fields: [storeLinks.pageId],
    references: [storePages.id],
  }),
  product: one(products, {
    fields: [storeLinks.productId],
    references: [products.id],
  }),
  collection: one(collections, {
    fields: [storeLinks.collectionId],
    references: [collections.id],
  }),
}));

export const storeSectionsRelations = relations(
  storeSections,
  ({ one, many }) => ({
    store: one(stores, {
      fields: [storeSections.storeId],
      references: [stores.id],
    }),
    translations: many(storeSectionTranslations),
  }),
);

export const storeSectionTranslationsRelations = relations(
  storeSectionTranslations,
  ({ one }) => ({
    section: one(storeSections, {
      fields: [storeSectionTranslations.sectionId],
      references: [storeSections.id],
    }),
  }),
);
