import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import { shippingRates } from "./schema/index.ts";
import {
  addShippingRate,
  listShippingRates,
  listShippingRateTranslations,
  maxShippingRates,
  removeShippingRate,
  updateShippingRate,
} from "./shipping.ts";
import { getStoreBySlug } from "./storefront.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

async function storeId(slug: string) {
  const store = await getStoreBySlug(db, slug);
  assert.ok(store);
  return store.id;
}

describe("shipping rates", () => {
  test("lists a store's rates cheapest first, up to Stripe's limit", async () => {
    const kickflip = await storeId("kickflip");
    for (let index = 0; index < maxShippingRates; index++) {
      assert.equal(
        await addShippingRate(db, kickflip, {
          name: `Rate ${index}`,
          amount: 1000 - index * 100,
        }),
        true,
      );
    }
    assert.equal(
      await addShippingRate(db, kickflip, { name: "One too many", amount: 0 }),
      false,
    );

    const rates = await listShippingRates(db, kickflip);
    assert.equal(rates.length, maxShippingRates);
    assert.deepEqual(
      rates.map((rate) => rate.amount),
      [600, 700, 800, 900, 1000],
    );
  });

  test("keeps each store's rates to itself", async () => {
    const kickflip = await storeId("kickflip");
    const rayo = await storeId("rayo");
    const [rate] = await listShippingRates(db, kickflip);
    assert.ok(rate);

    assert.deepEqual(await listShippingRates(db, rayo), []);
    assert.equal(await removeShippingRate(db, rayo, rate.id), false);
    assert.equal(await removeShippingRate(db, kickflip, rate.id), true);
    assert.equal((await listShippingRates(db, kickflip)).length, 4);
  });

  test("edits a rate in place, only within its own store", async () => {
    const kickflip = await storeId("kickflip");
    const rayo = await storeId("rayo");
    const [rate] = await listShippingRates(db, kickflip);
    assert.ok(rate);

    const edit = { name: "Express", amount: 1500 };
    assert.equal(await updateShippingRate(db, rayo, rate.id, edit), false);
    assert.equal(await updateShippingRate(db, kickflip, rate.id, edit), true);

    const rates = await listShippingRates(db, kickflip);
    assert.equal(rates.length, 4);
    assert.deepEqual(
      rates.find((item) => item.id === rate.id),
      { id: rate.id, ...edit, kind: "delivery", translationLocale: null },
    );
    await assert.rejects(
      updateShippingRate(db, kickflip, rate.id, { name: "Paid", amount: -1 }),
    );
  });

  test("refuses a negative amount", async () => {
    const rayo = await storeId("rayo");
    await assert.rejects(
      addShippingRate(db, rayo, { name: "Paid to ship", amount: -1 }),
    );
  });

  test("offers checkout no more rates than Stripe takes, even past the cap", async () => {
    const rayo = await storeId("rayo");
    await db.insert(shippingRates).values(
      Array.from({ length: maxShippingRates + 2 }, (_, index) => ({
        storeId: rayo,
        name: `Rate ${index}`,
        amount: index * 100,
      })),
    );
    const rates = await listShippingRates(db, rayo);
    assert.equal(rates.length, maxShippingRates);
    assert.equal(rates[0]?.amount, 0);
  });

  test("lists delivery before pickup, so checkout doesn't preselect pickup", async () => {
    const rayo = await storeId("rayo");
    await db.delete(shippingRates).where(eq(shippingRates.storeId, rayo));
    await addShippingRate(db, rayo, {
      name: "Pickup",
      amount: 0,
      kind: "pickup",
    });
    await addShippingRate(db, rayo, { name: "Express", amount: 3000 });
    await addShippingRate(db, rayo, { name: "Standard", amount: 1500 });

    const rates = await listShippingRates(db, rayo);
    assert.deepEqual(
      rates.map((rate) => [rate.name, rate.kind]),
      [
        ["Standard", "delivery"],
        ["Express", "delivery"],
        ["Pickup", "pickup"],
      ],
    );

    const [pickup] = rates.slice(-1);
    assert.ok(pickup);
    await updateShippingRate(db, rayo, pickup.id, {
      name: "Courier",
      amount: 500,
      kind: "delivery",
    });
    assert.equal((await listShippingRates(db, rayo))[0]?.name, "Courier");
  });

  test("names rates in the buyer's language, falling back to the default name", async () => {
    const kickflip = await storeId("kickflip");
    const rayo = await storeId("rayo");
    await db.delete(shippingRates).where(eq(shippingRates.storeId, kickflip));
    await addShippingRate(db, kickflip, {
      name: "Standard",
      amount: 599,
      translations: { es: "Estándar", de: " " },
    });
    await addShippingRate(db, kickflip, { name: "Express", amount: 1899 });

    const names = async (locale?: string) =>
      (await listShippingRates(db, kickflip, locale)).map((rate) => rate.name);
    assert.deepEqual(await names("es"), ["Estándar", "Express"]);
    assert.deepEqual(await names("de"), ["Standard", "Express"]);
    assert.deepEqual(await names(), ["Standard", "Express"]);

    const [standard] = await listShippingRates(db, kickflip);
    assert.ok(standard);
    assert.equal(
      await updateShippingRate(db, rayo, standard.id, {
        name: "Taken",
        amount: 0,
        translations: { es: "Robado" },
      }),
      false,
    );
    assert.equal(
      await updateShippingRate(db, kickflip, standard.id, {
        name: "Standard",
        amount: 599,
        translations: { de: "Standardversand" },
      }),
      true,
    );
    assert.deepEqual(await names("es"), ["Standard", "Express"]);
    assert.deepEqual(await names("de"), ["Standardversand", "Express"]);
    assert.deepEqual(await listShippingRateTranslations(db, rayo), []);

    await removeShippingRate(db, kickflip, standard.id);
    assert.deepEqual(await listShippingRateTranslations(db, kickflip), []);
  });
});
