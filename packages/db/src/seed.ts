import { env, type ServerEnv } from "@skateshop/env/server";
import { eq, inArray, or } from "drizzle-orm";
import { Stripe } from "stripe";

import { getUnpooledDatabaseUrl } from "./database-url.ts";
import { createDb, type Database } from "./index.ts";
import { assertLocalDatabase } from "./local-database.ts";
import { socialPlatformMeta } from "./navigation.ts";
import {
  collections,
  collectionTranslations,
  discountCodes,
  giftCards,
  giftCardTransactions,
  orderItems,
  orders,
  productCollections,
  productImages,
  products,
  productTranslations,
  shippingRates,
  shippingRateTranslations,
  storeLinks,
  storePages,
  storePageTranslations,
  storePosts,
  storePostTranslations,
  stores,
  variants,
  variantTranslations,
} from "./schema/index.ts";
import { demoStores } from "./seed-data.ts";
import {
  applyDemoDiscountUses,
  createDemoDiscountStripe,
  demoDiscounts,
  getDemoDiscountId,
  getDemoDiscountTerms,
  provisionDemoDiscounts,
  type ProvisionedDiscount,
} from "./seed-discounts.ts";
import { buildDemoGiftCards } from "./seed-gift-cards.ts";
import { buildDemoOrders, seedId } from "./seed-orders.ts";
import {
  accountIncludes,
  canAccountAcceptPayments,
  isLiveStripeKey,
} from "./stripe-account.ts";
import { ensureUser } from "./users.ts";

export const placeholderOwnerId = "user_seed";

export interface SeedOptions {
  /** The time demo orders count back from. */
  now?: Date;
  /** Seeds only the stores, products, translations and variants that tests build on. */
  isMinimal?: boolean;
  /** The Stripe connected account every demo store sells through, with whether Stripe lets it take card payments. */
  stripeAccount?: DemoStripeAccount;
  /** The Stripe coupon and promotion code for each demo discount code, by row ID, from `provisionDemoDiscounts`. */
  discounts?: Map<string, ProvisionedDiscount>;
}

export interface DemoStripeAccount {
  id: string;
  canAcceptPayments: boolean;
}

export interface SeededStore {
  slug: string;
  name: string;
  defaultLocale: string;
  isConnected: boolean;
  canAcceptPayments: boolean;
  products: number;
  collections: number;
  variants: number;
  images: number;
  shippingRates: number;
  orders: Record<string, number>;
  discountCodes: string[];
}

export async function seed(
  db: Database,
  ownerId: string,
  options: SeedOptions = {},
) {
  const {
    now = new Date(),
    isMinimal = false,
    stripeAccount,
    discounts,
  } = options;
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

    if (stripeAccount) {
      const linked = await tx
        .select({ id: stores.id, slug: stores.slug })
        .from(stores)
        .where(eq(stores.stripeAccountId, stripeAccount.id));
      const other = linked.find((store) => !existingIds.includes(store.id));
      if (other) {
        throw new Error(
          `The Stripe account ${stripeAccount.id} already belongs to ${other.slug}. Nothing was seeded. Use another sandbox connected account.`,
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
        pages: storePagesData = [],
        posts: storePostsData = [],
        navigation: storeNavigationData,
        shippingRates: storeRates,
        buyers,
        orderCount,
        trackingPrefix,
        ...storeValues
      } = demoStore;
      const storeId = seedId(`store:${storeValues.slug}`);
      await tx.insert(stores).values({
        ...storeValues,
        id: storeId,
        ownerId,
        isDemo: true,
        stripeAccountId: stripeAccount?.id ?? null,
        canAcceptPayments: stripeAccount?.canAcceptPayments ?? false,
      });

      const summary: SeededStore = {
        slug: storeValues.slug,
        name: storeValues.name,
        defaultLocale: storeValues.defaultLocale ?? "en",
        isConnected: Boolean(stripeAccount),
        canAcceptPayments: stripeAccount?.canAcceptPayments ?? false,
        products: 0,
        collections: 0,
        variants: 0,
        images: 0,
        shippingRates: 0,
        orders: {},
        discountCodes: [],
      };
      const orderVariants: Parameters<typeof buildDemoOrders>[1] = [];
      const productIds = new Map<string, string>();
      const collectionIds = new Map<string, string>();
      const pageIds = new Map<string, string>();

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
        collectionIds.set(defaultSlug, collectionId);
        summary.collections += 1;
      }

      if (!isMinimal) {
        for (const [position, page] of storePagesData.entries()) {
          const defaultSlug = page.translations.find(
            (translation) => translation.locale === summary.defaultLocale,
          )?.slug;
          if (!defaultSlug) continue;
          const pageId = seedId(`${storeValues.slug}:page:${defaultSlug}`);
          await tx
            .insert(storePages)
            .values({ id: pageId, storeId, kind: page.kind, position });
          await tx.insert(storePageTranslations).values(
            page.translations.map((translation) => ({
              ...translation,
              pageId,
              storeId,
            })),
          );
          pageIds.set(defaultSlug, pageId);
        }

        for (const post of storePostsData) {
          const defaultSlug = post.translations.find(
            (translation) => translation.locale === summary.defaultLocale,
          )?.slug;
          if (!defaultSlug) continue;
          const postId = seedId(`${storeValues.slug}:post:${defaultSlug}`);
          const { publishedInDays, translations, ...postValues } = post;
          await tx.insert(storePosts).values({
            ...postValues,
            id: postId,
            storeId,
            status: "published",
            publishedAt: new Date(now.getTime() + publishedInDays * 86_400_000),
          });
          await tx.insert(storePostTranslations).values(
            translations.map((translation) => ({
              ...translation,
              postId,
              storeId,
            })),
          );
        }

        if (storeNavigationData) {
          const linkRows: (typeof storeLinks.$inferInsert)[] = [];
          function buildRow(
            placement: "header" | "footer",
            groupName: string | null,
            groupLabels: Record<string, string> | null,
            groupPosition: number,
            position: number,
            item: NonNullable<typeof storeNavigationData>["header"][number],
          ) {
            const key = `${storeValues.slug}:link:${placement}:${groupPosition}:${position}`;
            if (item.target.kind === "page") {
              const pageId = pageIds.get(item.target.slug);
              if (!pageId) return;
              linkRows.push({
                id: seedId(key),
                storeId,
                placement,
                groupName,
                groupLabels,
                groupPosition,
                position,
                label: item.label ?? "",
                labels: item.labels ?? null,
                targetKind: "page",
                pageId,
              });
            } else if (item.target.kind === "collection") {
              const collectionId = collectionIds.get(item.target.slug);
              if (!collectionId) return;
              linkRows.push({
                id: seedId(key),
                storeId,
                placement,
                groupName,
                groupLabels,
                groupPosition,
                position,
                label: item.label ?? "",
                labels: item.labels ?? null,
                targetKind: "collection",
                collectionId,
              });
            } else {
              linkRows.push({
                id: seedId(key),
                storeId,
                placement,
                groupName,
                groupLabels,
                groupPosition,
                position,
                label: item.label ?? "",
                labels: item.labels ?? null,
                targetKind: "path",
                url: item.target.path,
              });
            }
          }

          for (const [position, item] of storeNavigationData.header.entries()) {
            buildRow("header", null, null, 0, position, item);
          }
          for (const [
            groupPosition,
            column,
          ] of storeNavigationData.footerColumns.entries()) {
            for (const [position, item] of column.links.entries()) {
              buildRow(
                "footer",
                column.heading,
                column.headingLabels ?? null,
                groupPosition,
                position,
                item,
              );
            }
          }
          for (const [
            position,
            social,
          ] of storeNavigationData.social.entries()) {
            linkRows.push({
              id: seedId(`${storeValues.slug}:social:${social.platform}`),
              storeId,
              placement: "social",
              groupName: social.platform,
              groupPosition: 0,
              position,
              label: socialPlatformMeta[social.platform].label,
              targetKind: "url",
              url: social.url,
            });
          }
          if (linkRows.length > 0) {
            await tx.insert(storeLinks).values(linkRows);
          }
        }

        if (storeRates.length > 0) {
          const rateRows = storeRates.map(
            ({ translations: _translations, ...rate }, position) => ({
              ...rate,
              id: seedId(`${storeValues.slug}:shipping:${position}`),
              storeId,
            }),
          );
          await tx.insert(shippingRates).values(rateRows);
          const translationRows = storeRates.flatMap((rate, position) =>
            Object.entries(rate.translations ?? {}).map(([locale, name]) => ({
              rateId: rateRows[position]!.id,
              storeId,
              locale,
              name,
            })),
          );
          if (translationRows.length > 0) {
            await tx.insert(shippingRateTranslations).values(translationRows);
          }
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
        for (const discount of demoDiscounts[storeValues.slug] ?? []) {
          const id = getDemoDiscountId(storeValues.slug, discount.code);
          const provisioned = discounts?.get(id);
          if (!stripeAccount || !provisioned) continue;
          const row = {
            ...getDemoDiscountTerms(
              discount,
              storeValues.currency ?? "usd",
              now,
            ),
            expiresAt: provisioned.expiresAt,
            ...provisioned.stripe,
            id,
            storeId,
            endedAt:
              discount.endedDaysAgo === undefined
                ? null
                : new Date(now.getTime() - discount.endedDaysAgo * 86_400_000),
            createdAt: new Date(
              now.getTime() - discount.createdDaysAgo * 86_400_000,
            ),
          };
          await tx.insert(discountCodes).values(row);
          applyDemoDiscountUses(demoOrders.orders, row, discount.uses, now);
          summary.discountCodes.push(discount.code);
        }

        const demoCards = buildDemoGiftCards(
          {
            id: storeId,
            slug: storeValues.slug,
            currency: storeValues.currency ?? "usd",
            defaultLocale: summary.defaultLocale,
          },
          demoOrders.orders,
          now,
        );
        if (demoOrders.orders.length > 0) {
          await tx.insert(orders).values(demoOrders.orders);
          await tx.insert(orderItems).values(demoOrders.items);
        }
        if (demoCards.cards.length > 0) {
          await tx.insert(giftCards).values(demoCards.cards);
          await tx.insert(giftCardTransactions).values(demoCards.transactions);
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

type RetrieveAccount = (
  accountId: string,
  secretKey: string,
) => Promise<Parameters<typeof canAccountAcceptPayments>[0]>;

async function retrieveStripeAccount(accountId: string, secretKey: string) {
  return new Stripe(secretKey).v2.core.accounts.retrieve(accountId, {
    include: accountIncludes,
  });
}

/** Loads the demo Stripe account from `STRIPE_DEMO_ACCOUNT_ID` and its status from Stripe, or says why the demo stores go without one. */
export async function loadDemoStripeAccount(
  retrieve: RetrieveAccount = retrieveStripeAccount,
  source: Pick<ServerEnv, "STRIPE_DEMO_ACCOUNT_ID" | "STRIPE_SECRET_KEY"> = env,
): Promise<{ account?: DemoStripeAccount; note?: string }> {
  const accountId = source.STRIPE_DEMO_ACCOUNT_ID;
  if (!accountId) {
    return {
      note: "STRIPE_DEMO_ACCOUNT_ID is not set, so the demo stores won't take payments. Set it to a test-mode connected account to turn on their checkout.",
    };
  }

  const secretKey = source.STRIPE_SECRET_KEY;
  if (!secretKey) {
    throw new Error(
      "STRIPE_DEMO_ACCOUNT_ID is set but STRIPE_SECRET_KEY is not, so the seed can't check the account. Nothing was seeded.",
    );
  }
  if (isLiveStripeKey(secretKey)) {
    return {
      note: "STRIPE_SECRET_KEY is a live key, so the seed ignores STRIPE_DEMO_ACCOUNT_ID and the demo stores won't take payments.",
    };
  }

  let account;
  try {
    account = await retrieve(accountId, secretKey);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Stripe couldn't load STRIPE_DEMO_ACCOUNT_ID ${accountId} (${reason}). Check that it is a connected account of the platform STRIPE_SECRET_KEY belongs to. Nothing was seeded.`,
      { cause: error },
    );
  }
  const canAcceptPayments = canAccountAcceptPayments(account);
  return {
    account: { id: accountId, canAcceptPayments },
    note: canAcceptPayments
      ? undefined
      : `The Stripe account ${accountId} can't take card payments yet, so the demo stores won't either. Finish its onboarding in the Stripe Dashboard and seed again.`,
  };
}

function formatSummary(
  seeded: SeededStore[],
  ownerId: string,
  stripeNote?: string,
) {
  const port = process.env.PORT || "3000";
  const rootDomain = env.ROOT_DOMAIN ?? "localhost";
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
      `  Discount codes: ${store.discountCodes.join(", ") || "none"}`,
      `  Checkout: ${store.canAcceptPayments ? "on, through the demo Stripe account" : store.isConnected ? "off, the demo Stripe account can't take card payments" : "off, no Stripe account"}`,
      `  Storefront: ${storefront}  or  ${platform}/s/${store.slug}`,
      `  Dashboard:  ${platform}/dashboard/${store.slug}`,
      "",
    );
  }
  if (stripeNote) lines.push(stripeNote);
  if (ownerId === placeholderOwnerId) {
    lines.push(
      `The dashboard shows these stores only to their owner. Set SEED_OWNER_ID to your Clerk user ID and seed again to see them there.`,
    );
  }
  return lines.join("\n");
}

export async function runSeed(db: Database) {
  const ownerId = env.SEED_OWNER_ID ?? placeholderOwnerId;
  const { account, note } = await loadDemoStripeAccount();
  const discounts = new Map<string, ProvisionedDiscount>();
  const notes = note ? [note] : [];
  const now = new Date();
  if (account && env.STRIPE_SECRET_KEY) {
    const stripe = createDemoDiscountStripe(new Stripe(env.STRIPE_SECRET_KEY));
    for (const store of demoStores) {
      const { provisioned, skipped } = await provisionDemoDiscounts(
        stripe,
        account.id,
        { slug: store.slug, currency: store.currency ?? "usd" },
        now,
      );
      for (const [id, discount] of provisioned) discounts.set(id, discount);
      if (skipped.length > 0) {
        notes.push(
          `The Stripe account already has active codes ${skipped.join(", ")} that the seed didn't make, so ${store.slug} goes without them.`,
        );
      }
    }
  }
  const seeded = await seed(db, ownerId, {
    now,
    stripeAccount: account,
    discounts,
  });
  console.log(formatSummary(seeded, ownerId, notes.join("\n")));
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
