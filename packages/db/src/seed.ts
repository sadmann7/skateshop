import { eq, inArray, or } from "drizzle-orm";

import { getUnpooledDatabaseUrl } from "./env.ts";
import { createDb, type Database } from "./index.ts";
import { assertLocalDatabase } from "./local-database.ts";
import {
  collections,
  collectionTranslations,
  orderItems,
  orders,
  productCollections,
  productImages,
  products,
  productTranslations,
  shippingRates,
  stores,
  variants,
  variantTranslations,
} from "./schema/index.ts";
import { demoStores } from "./seed-data.ts";
import { buildDemoOrders, seedId } from "./seed-orders.ts";
import { ensureUser } from "./users.ts";

export const placeholderOwnerId = "user_seed";

export interface SeedOptions {
  /** The time demo orders count back from. */
  now?: Date;
  /** Seeds only the stores, products, translations and variants that tests build on. */
  isMinimal?: boolean;
  /** A Stripe sandbox connected account to link to the first demo store, so its cart and checkout work. */
  stripeAccountId?: string;
}

export interface SeededStore {
  slug: string;
  name: string;
  defaultLocale: string;
  isConnected: boolean;
  products: number;
  collections: number;
  variants: number;
  images: number;
  shippingRates: number;
  orders: Record<string, number>;
}

export async function seed(
  db: Database,
  ownerId: string,
  options: SeedOptions = {},
) {
  const { now = new Date(), isMinimal = false, stripeAccountId } = options;
  const slugs = demoStores.map((store) => store.slug);
  const storeIds = slugs.map((slug) => seedId(`store:${slug}`));
  const replaceableOwners = new Set([ownerId, placeholderOwnerId]);

  return db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: stores.id, slug: stores.slug, ownerId: stores.ownerId })
      .from(stores)
      .where(or(inArray(stores.slug, slugs), inArray(stores.id, storeIds)));

    const claimed = existing.filter(
      (store) => !replaceableOwners.has(store.ownerId),
    );
    if (claimed.length > 0) {
      const taken = claimed
        .map((store) => `${store.slug} (${store.ownerId})`)
        .join(", ");
      throw new Error(
        `The demo slugs ${taken} belong to another owner. Nothing was seeded. Seed a database where those slugs are free.`,
      );
    }

    const existingIds = existing.map((store) => store.id);

    if (stripeAccountId) {
      const [linked] = await tx
        .select({ id: stores.id, slug: stores.slug })
        .from(stores)
        .where(eq(stores.stripeAccountId, stripeAccountId));
      if (linked && !existingIds.includes(linked.id)) {
        throw new Error(
          `The Stripe account ${stripeAccountId} already belongs to ${linked.slug}. Nothing was seeded. Use another sandbox connected account.`,
        );
      }
    }

    if (existingIds.length > 0) {
      await tx.delete(orders).where(inArray(orders.storeId, existingIds));
      await tx.delete(stores).where(inArray(stores.id, existingIds));
    }

    await ensureUser(tx, ownerId);

    const seeded: SeededStore[] = [];

    for (const demoStore of demoStores) {
      const {
        products: storeProducts,
        collections: storeCollections,
        shippingRates: storeRates,
        buyers,
        orderCount,
        trackingPrefix,
        ...storeValues
      } = demoStore;
      const storeId = seedId(`store:${storeValues.slug}`);
      const isConnected = Boolean(stripeAccountId) && seeded.length === 0;
      await tx.insert(stores).values({
        ...storeValues,
        id: storeId,
        ownerId,
        ...(isConnected ? { stripeAccountId, canAcceptPayments: true } : {}),
      });

      const summary: SeededStore = {
        slug: storeValues.slug,
        name: storeValues.name,
        defaultLocale: storeValues.defaultLocale ?? "en",
        isConnected,
        products: 0,
        collections: 0,
        variants: 0,
        images: 0,
        shippingRates: 0,
        orders: {},
      };
      const orderVariants: Parameters<typeof buildDemoOrders>[1] = [];
      const productIds = new Map<string, string>();

      for (const product of storeProducts) {
        if (isMinimal && product.isShowcase) continue;

        const defaultSlug = product.translations.find(
          (translation) => translation.locale === summary.defaultLocale,
        )?.slug;
        if (!defaultSlug) {
          throw new Error(
            `A ${storeValues.slug} product has no ${summary.defaultLocale} translation.`,
          );
        }
        const productKey = `${storeValues.slug}:product:${defaultSlug}`;
        const productId = seedId(productKey);
        const productName =
          product.translations.find(
            (translation) => translation.locale === summary.defaultLocale,
          )?.name ?? defaultSlug;

        await tx.insert(products).values({
          id: productId,
          storeId,
          status: product.status ?? "active",
        });
        await tx.insert(productTranslations).values(
          product.translations.map((translation) => ({
            ...translation,
            productId,
            storeId,
          })),
        );
        const variantRows = product.variants.map(
          ({ name, options, sku, price, inventory }, position) => ({
            name,
            options,
            sku,
            price,
            inventory,
            id: seedId(`${productKey}:variant:${sku ?? position}`),
            productId,
            storeId,
            position,
          }),
        );
        await tx.insert(variants).values(variantRows);
        const variantNames = variantRows.flatMap((variant, index) =>
          Object.entries(product.variants[index]?.translations ?? {}).map(
            ([locale, name]) => ({
              variantId: variant.id,
              storeId,
              locale,
              name,
            }),
          ),
        );
        if (variantNames.length > 0) {
          await tx.insert(variantTranslations).values(variantNames);
        }
        productIds.set(defaultSlug, productId);
        summary.products += 1;
        summary.variants += variantRows.length;

        for (const variant of product.status === "draft" ? [] : variantRows) {
          orderVariants.push({
            id: variant.id,
            productName,
            variantName: variant.name,
            price: variant.price,
          });
        }

        if (isMinimal) continue;

        if (product.images.length > 0) {
          await tx.insert(productImages).values(
            product.images.map((image, position) => ({
              id: seedId(`${productKey}:image:${position}`),
              productId,
              storeId,
              key: `seed/${storeValues.slug}/${defaultSlug}/${position}`,
              url: image.url,
              alt: image.alt,
              width: image.width,
              height: image.height,
              position,
            })),
          );
          summary.images += product.images.length;
        }
      }

      for (const [position, collection] of storeCollections.entries()) {
        const defaultSlug = collection.translations.find(
          (translation) => translation.locale === summary.defaultLocale,
        )?.slug;
        if (!defaultSlug) {
          throw new Error(
            `A ${storeValues.slug} collection has no ${summary.defaultLocale} translation.`,
          );
        }
        const collectionId = seedId(
          `${storeValues.slug}:collection:${defaultSlug}`,
        );
        await tx
          .insert(collections)
          .values({ id: collectionId, storeId, position });
        await tx.insert(collectionTranslations).values(
          collection.translations.map((translation) => ({
            ...translation,
            collectionId,
            storeId,
          })),
        );
        const members = collection.products.flatMap((slug) => {
          const productId = productIds.get(slug);
          if (productId) return [productId];
          if (isMinimal) return [];
          throw new Error(
            `The ${storeValues.slug} collection ${defaultSlug} lists ${slug}, which isn't a product.`,
          );
        });
        if (members.length > 0) {
          await tx.insert(productCollections).values(
            members.map((productId, index) => ({
              collectionId,
              productId,
              storeId,
              position: index,
            })),
          );
        }
        summary.collections += 1;
      }

      if (!isMinimal) {
        if (storeRates.length > 0) {
          await tx.insert(shippingRates).values(
            storeRates.map((rate, position) => ({
              ...rate,
              id: seedId(`${storeValues.slug}:shipping:${position}`),
              storeId,
            })),
          );
          summary.shippingRates = storeRates.length;
        }

        const demoOrders = buildDemoOrders(
          {
            id: storeId,
            slug: storeValues.slug,
            currency: storeValues.currency ?? "usd",
            defaultLocale: summary.defaultLocale,
            orderCount,
            trackingPrefix,
            buyers,
            shippingRates: storeRates,
          },
          orderVariants,
          now,
        );
        if (demoOrders.orders.length > 0) {
          await tx.insert(orders).values(demoOrders.orders);
          await tx.insert(orderItems).values(demoOrders.items);
        }
        for (const order of demoOrders.orders) {
          const status = order.status ?? "pending";
          summary.orders[status] = (summary.orders[status] ?? 0) + 1;
        }
      }

      seeded.push(summary);
    }

    return seeded;
  });
}

function formatSummary(seeded: SeededStore[], ownerId: string) {
  const port = process.env.PORT || "3000";
  const rootDomain = process.env.ROOT_DOMAIN || "localhost";
  const isLocalRoot = rootDomain === "localhost";
  const platform = isLocalRoot
    ? `http://localhost:${port}`
    : `https://${rootDomain}`;

  const lines = [`Seeded ${seeded.length} demo stores for ${ownerId}.`, ""];
  for (const store of seeded) {
    const orderCounts = Object.entries(store.orders)
      .map(([status, count]) => `${count} ${status}`)
      .join(", ");
    const storefront = isLocalRoot
      ? `http://${store.slug}.localhost:${port}`
      : `https://${store.slug}.${rootDomain}`;
    lines.push(
      `${store.name} (${store.slug})`,
      `  ${store.products} products, ${store.collections} collections, ${store.variants} variants, ${store.images} images, ${store.shippingRates} shipping rates`,
      `  Orders: ${orderCounts || "none"}`,
      `  Checkout: ${store.isConnected ? "on, through the linked Stripe account" : "off, no Stripe account"}`,
      `  Storefront: ${storefront}  or  ${platform}/s/${store.slug}`,
      `  Dashboard:  ${platform}/dashboard/${store.slug}`,
      "",
    );
  }
  if (!seeded.some((store) => store.isConnected)) {
    lines.push(
      `Set SEED_STRIPE_ACCOUNT_ID to a US connected account in the Stripe sandbox and seed again to turn on the cart and checkout for ${seeded[0]?.slug}.`,
    );
  }
  if (ownerId === placeholderOwnerId) {
    lines.push(
      `The dashboard shows these stores only to their owner. Set SEED_OWNER_ID to your Clerk user ID and seed again to see them there.`,
    );
  }
  return lines.join("\n");
}

export async function runSeed(db: Database) {
  const ownerId = process.env.SEED_OWNER_ID || placeholderOwnerId;
  const seeded = await seed(db, ownerId, {
    stripeAccountId: process.env.SEED_STRIPE_ACCOUNT_ID || undefined,
  });
  console.log(formatSummary(seeded, ownerId));
}

if (import.meta.main) {
  const url = getUnpooledDatabaseUrl();
  assertLocalDatabase(url, "db:seed");
  const db = createDb(url);
  try {
    await runSeed(db);
  } finally {
    await db.$client.end();
  }
}
