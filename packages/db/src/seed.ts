import { inArray } from "drizzle-orm";

import { getUnpooledDatabaseUrl } from "./env.ts";
import { createDb, type Database } from "./index.ts";
import {
  orders,
  products,
  productTranslations,
  stores,
  variants,
} from "./schema/index.ts";
import { demoStores } from "./seed-data.ts";
import { ensureUser } from "./users.ts";

export const placeholderOwnerId = "user_seed";

export async function seed(db: Database, ownerId: string) {
  const slugs = demoStores.map((store) => store.slug);
  const replaceableOwners = new Set([ownerId, placeholderOwnerId]);

  await db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: stores.id, slug: stores.slug, ownerId: stores.ownerId })
      .from(stores)
      .where(inArray(stores.slug, slugs));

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

    if (existingIds.length > 0) {
      await tx.delete(orders).where(inArray(orders.storeId, existingIds));
      await tx.delete(stores).where(inArray(stores.id, existingIds));
    }

    await ensureUser(tx, ownerId);

    for (const { products: storeProducts, ...storeValues } of demoStores) {
      const [store] = await tx
        .insert(stores)
        .values({ ...storeValues, ownerId })
        .returning({ id: stores.id });
      if (!store) throw new Error(`Could not create ${storeValues.slug}.`);

      for (const product of storeProducts) {
        const [row] = await tx
          .insert(products)
          .values({ storeId: store.id, status: "active" })
          .returning({ id: products.id });
        if (!row) throw new Error("Could not create a product.");

        await tx.insert(productTranslations).values(
          product.translations.map((translation) => ({
            ...translation,
            productId: row.id,
            storeId: store.id,
          })),
        );
        await tx.insert(variants).values(
          product.variants.map((variant, position) => ({
            ...variant,
            productId: row.id,
            storeId: store.id,
            position,
          })),
        );
      }
    }
  });
}

if (import.meta.main) {
  const db = createDb(getUnpooledDatabaseUrl());
  try {
    await seed(db, process.env.SEED_OWNER_ID || placeholderOwnerId);
    console.log(`Seeded ${demoStores.length} demo stores.`);
  } finally {
    await db.$client.end();
  }
}
