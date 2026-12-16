import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";

import {
  activateGiftCard,
  addGiftCard,
  generateGiftCardCode,
  getGiftCard,
  getGiftCardSettings,
  listGiftCards,
  maskGiftCardCode,
  normalizeGiftCardCode,
  setGiftCardDisabled,
  updateGiftCardSettings,
} from "./gift-cards.ts";
import { giftCards } from "./schema/index.ts";
import { getStoreBySlug } from "./storefront.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

let kickflip: string;
let rayo: string;

before(async () => {
  const kickflipStore = await getStoreBySlug(db, "kickflip");
  const rayoStore = await getStoreBySlug(db, "rayo");
  assert.ok(kickflipStore && rayoStore);
  kickflip = kickflipStore.id;
  rayo = rayoStore.id;
});

beforeEach(async () => {
  await db.delete(giftCards);
});

async function addActiveCard(storeId: string, amount = 5000) {
  const card = await addGiftCard(db, {
    storeId,
    currency: "usd",
    amount,
    locale: "en",
    recipientEmail: "maya@example.com",
  });
  assert.ok(await activateGiftCard(db, { id: card.id, storeId }));
  return card;
}

describe("gift card codes", () => {
  test("generates four groups of four characters that read back the same", () => {
    const code = generateGiftCardCode();
    assert.match(code, /^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/);
    assert.equal(normalizeGiftCardCode(code), code);
    assert.equal(
      normalizeGiftCardCode(code.toLowerCase().replaceAll("-", " ")),
      code,
    );
  });

  test("rejects anything that can't be a card code", () => {
    assert.equal(normalizeGiftCardCode("SPRING20"), null);
    assert.equal(normalizeGiftCardCode("ABCD-EFGH-JKLM-NPQ!"), null);
    assert.equal(normalizeGiftCardCode("ABCD-EFGH-JKLM-NPQRS"), null);
  });

  test("masks all but the last group", () => {
    assert.equal(maskGiftCardCode("ABCD-EFGH-JKLM-NPQR"), "•••• NPQR");
  });
});

describe("gift card settings", () => {
  test("saves amounts smallest first and stays off without amounts", async () => {
    await updateGiftCardSettings(db, kickflip, {
      hasGiftCards: true,
      amounts: [10_000, 2500, 5000, 2500],
    });
    assert.deepEqual(await getGiftCardSettings(db, kickflip), {
      hasGiftCards: true,
      amounts: [2500, 5000, 10_000],
    });

    await updateGiftCardSettings(db, kickflip, {
      hasGiftCards: true,
      amounts: [],
    });
    assert.deepEqual(await getGiftCardSettings(db, kickflip), {
      hasGiftCards: false,
      amounts: [],
    });
  });
});

describe("gift cards in the dashboard", () => {
  test("activates a card once, with its full amount as the balance", async () => {
    const card = await addGiftCard(db, {
      storeId: kickflip,
      currency: "usd",
      amount: 5000,
      locale: "en",
    });
    assert.equal(await getGiftCard(db, kickflip, card.id), undefined);

    assert.ok(await activateGiftCard(db, { id: card.id, storeId: kickflip }));
    assert.equal(
      await activateGiftCard(db, { id: card.id, storeId: kickflip }),
      false,
    );
    const detail = await getGiftCard(db, kickflip, card.id);
    assert.equal(detail?.balance, 5000);
    assert.deepEqual(
      detail?.history.map((entry) => [entry.kind, entry.amount]),
      [["issued", 5000]],
    );
  });

  test("lists only a store's own activated cards", async () => {
    const active = await addActiveCard(kickflip);
    await addGiftCard(db, {
      storeId: kickflip,
      currency: "usd",
      amount: 2500,
      locale: "en",
    });
    await addActiveCard(rayo);

    const cards = await listGiftCards(db, kickflip);
    assert.deepEqual(
      cards.map((card) => card.id),
      [active.id],
    );
    assert.equal(cards[0]?.lastUsedAt, null);
    assert.equal(await getGiftCard(db, rayo, active.id), undefined);
  });

  test("disables and turns a card back on, only in its own store", async () => {
    const card = await addActiveCard(kickflip);
    assert.equal(await setGiftCardDisabled(db, rayo, card.id, true), false);
    assert.ok(await setGiftCardDisabled(db, kickflip, card.id, true));
    const [disabled] = await db
      .select({ disabledAt: giftCards.disabledAt })
      .from(giftCards)
      .where(eq(giftCards.id, card.id));
    assert.ok(disabled?.disabledAt);

    assert.ok(await setGiftCardDisabled(db, kickflip, card.id, false));
    assert.equal((await getGiftCard(db, kickflip, card.id))?.disabledAt, null);
  });
});
