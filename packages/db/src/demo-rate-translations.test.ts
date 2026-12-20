import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, describe, test } from "node:test";

import { stores } from "./schema/index.ts";
import { addShippingRate, listShippingRates } from "./shipping.ts";
import { getStoreBySlug } from "./storefront.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

async function runMigration() {
  await client.exec(
    await readFile(
      new URL("../drizzle/0051_demo_rate_translations.sql", import.meta.url),
      "utf8",
    ),
  );
}

async function getStoreId(slug: string) {
  const store = await getStoreBySlug(db, slug);
  assert.ok(store);
  return store.id;
}

async function listNames(storeId: string, locale: string) {
  const rates = await listShippingRates(db, storeId, locale);
  return rates.map((rate) => rate.name);
}

describe("demo rate translations migration", () => {
  test("names the rates of demo stores seeded before rates had translations", async () => {
    const kickflip = await getStoreId("kickflip");
    const rayo = await getStoreId("rayo");
    await addShippingRate(db, kickflip, {
      name: "Local pickup",
      amount: 0,
      kind: "pickup",
    });
    await addShippingRate(db, kickflip, {
      name: "Standard (5–7 days)",
      amount: 599,
    });
    await addShippingRate(db, kickflip, {
      name: "Express (1–2 days)",
      amount: 1899,
      translations: { es: "Urgente" },
    });
    await addShippingRate(db, rayo, { name: "توصيل داخل دبي", amount: 1500 });
    await addShippingRate(db, rayo, { name: "شحن لكل الإمارات", amount: 3000 });

    await runMigration();

    assert.deepEqual(await listNames(kickflip, "es"), [
      "Estándar (5–7 días)",
      "Urgente",
      "Recogida en tienda",
    ]);
    assert.deepEqual(await listNames(rayo, "en"), [
      "Delivery within Dubai",
      "Shipping across the UAE",
    ]);
  });

  test("leaves a seller's own store alone", async () => {
    const kickflip = await getStoreId("kickflip");
    await db
      .update(stores)
      .set({ isDemo: false })
      .where(eq(stores.id, kickflip));
    await addShippingRate(db, kickflip, { name: "Local pickup", amount: 100 });

    await runMigration();

    const rates = await listShippingRates(db, kickflip, "es");
    assert.equal(
      rates.find((rate) => rate.amount === 100)?.translationLocale,
      null,
    );
  });
});
