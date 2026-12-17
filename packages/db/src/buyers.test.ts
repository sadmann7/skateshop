import { and, eq, sql } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";

import {
  createBuyerSignInCode,
  deleteBuyerAddress,
  deleteBuyerSession,
  getBuyerAddress,
  getBuyerBySession,
  listBuyerAddresses,
  listBuyerOrders,
  listOrderLinesByStatusToken,
  maxBuyerAddresses,
  maxBuyerSignInCodeAttempts,
  saveBuyerAddress,
  setDefaultBuyerAddress,
  verifyBuyerSignInCode,
} from "./buyers.ts";
import { markOrderPaid, reserveOrder } from "./checkout.ts";
import * as schema from "./schema/index.ts";
import { createTestDb } from "./testing.ts";

const { buyerSignInCodes, orders, stores, variants } = schema;

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

let rayoId = "";
let kickflipId = "";

before(async () => {
  const rows = await db
    .update(stores)
    .set({ stripeAccountId: sql`'acct_' || ${stores.slug}` })
    .returning({ id: stores.id, slug: stores.slug });
  rayoId = rows.find((row) => row.slug === "rayo")!.id;
  kickflipId = rows.find((row) => row.slug === "kickflip")!.id;
});

async function signIn(storeId: string, email: string) {
  const code = await createBuyerSignInCode(db, storeId, email);
  const result = await verifyBuyerSignInCode(db, storeId, email, code);
  assert.equal(result.status, "signedIn");
  if (result.status !== "signedIn") throw new Error("Not signed in.");
  return result;
}

const address = {
  name: "Ana Buyer",
  line1: "1 Main St",
  city: "Dubai",
  postalCode: "00000",
  country: "ae",
};

async function placeOrder(
  storeId: string,
  email: string | null,
  { isPaid = true } = {},
) {
  const [variant] = await db
    .select({ id: variants.id })
    .from(variants)
    .where(eq(variants.storeId, storeId))
    .limit(1);
  assert.ok(variant);
  const orderId = randomUUID();
  const sessionId = `cs_${orderId}`;
  const [store] = await db
    .select({ stripeAccountId: stores.stripeAccountId })
    .from(stores)
    .where(eq(stores.id, storeId));
  const stripeAccountId = store!.stripeAccountId!;
  assert.ok(
    await reserveOrder(db, {
      id: orderId,
      storeId,
      stripeAccountId,
      stripeCheckoutSessionId: sessionId,
      locale: "en",
      currency: "usd",
      items: [
        {
          variantId: variant.id,
          productName: "Deck",
          variantName: "8.25",
          unitPrice: 5000,
          quantity: 2,
        },
      ],
    }),
  );
  if (isPaid) {
    assert.ok(
      await markOrderPaid(db, stripeAccountId, {
        sessionId,
        email,
        total: 10000,
        stripePaymentIntentId: `pi_${orderId}`,
        shippingAddress: null,
        shippingTotal: 0,
        shippingRateName: null,
        discount: null,
        taxTotal: 0,
      }),
    );
  }
  const [order] = await db
    .select({ statusToken: orders.statusToken })
    .from(orders)
    .where(eq(orders.id, orderId));
  return { orderId, variantId: variant.id, token: order!.statusToken };
}

describe("buyer sign-in codes", () => {
  test("signs in with the emailed code once, whatever the email's case", async () => {
    const code = await createBuyerSignInCode(db, rayoId, " Case@Example.com ");
    assert.match(code, /^\d{6}$/);

    const result = await verifyBuyerSignInCode(
      db,
      rayoId,
      "case@example.com",
      code,
    );
    assert.equal(result.status, "signedIn");
    assert.deepEqual(
      await verifyBuyerSignInCode(db, rayoId, "case@example.com", code),
      { status: "invalid" },
    );
  });

  test("gives up on a code after too many wrong tries", async () => {
    const code = await createBuyerSignInCode(db, rayoId, "guess@example.com");
    const wrong = code === "000000" ? "111111" : "000000";
    for (let attempt = 0; attempt < maxBuyerSignInCodeAttempts; attempt++) {
      assert.deepEqual(
        await verifyBuyerSignInCode(db, rayoId, "guess@example.com", wrong),
        { status: "invalid" },
      );
    }
    assert.deepEqual(
      await verifyBuyerSignInCode(db, rayoId, "guess@example.com", code),
      { status: "expired" },
    );
  });

  test("refuses an expired code", async () => {
    const code = await createBuyerSignInCode(db, rayoId, "late@example.com");
    await db
      .update(buyerSignInCodes)
      .set({ expiresAt: sql`now() - interval '1 second'` })
      .where(eq(buyerSignInCodes.email, "late@example.com"));
    assert.deepEqual(
      await verifyBuyerSignInCode(db, rayoId, "late@example.com", code),
      { status: "expired" },
    );
  });

  test("a code from one store doesn't sign in at another", async () => {
    const code = await createBuyerSignInCode(db, rayoId, "two@example.com");
    assert.deepEqual(
      await verifyBuyerSignInCode(db, kickflipId, "two@example.com", code),
      { status: "invalid" },
    );
  });

  test("a new code replaces the one sent before it", async () => {
    const first = await createBuyerSignInCode(db, rayoId, "again@example.com");
    let second = first;
    while (second === first) {
      second = await createBuyerSignInCode(db, rayoId, "again@example.com");
    }
    assert.deepEqual(
      await verifyBuyerSignInCode(db, rayoId, "again@example.com", first),
      { status: "invalid" },
    );
    assert.equal(
      (await verifyBuyerSignInCode(db, rayoId, "again@example.com", second))
        .status,
      "signedIn",
    );
  });
});

describe("buyer sessions", () => {
  test("a session belongs to its store until the buyer signs out", async () => {
    const { token, buyerId } = await signIn(rayoId, "session@example.com");

    assert.equal((await getBuyerBySession(db, rayoId, token))?.id, buyerId);
    assert.equal(await getBuyerBySession(db, kickflipId, token), null);
    assert.equal(await getBuyerBySession(db, rayoId, "not-a-token"), null);

    await deleteBuyerSession(db, rayoId, token);
    assert.equal(await getBuyerBySession(db, rayoId, token), null);
  });

  test("the same email gets a separate account at each store", async () => {
    const rayo = await signIn(rayoId, "both@example.com");
    const kickflip = await signIn(kickflipId, "both@example.com");
    assert.notEqual(rayo.buyerId, kickflip.buyerId);
    assert.equal(
      (await signIn(rayoId, "both@example.com")).buyerId,
      rayo.buyerId,
    );
  });
});

describe("buyer orders", () => {
  test("lists the store's paid orders under the buyer's email, guest ones included", async () => {
    const guest = await placeOrder(rayoId, "Orders@Example.com");
    const later = await placeOrder(rayoId, "orders@example.com");
    await placeOrder(rayoId, "orders@example.com", { isPaid: false });
    await placeOrder(rayoId, "someone@example.com");
    await placeOrder(kickflipId, "orders@example.com");

    const listed = await listBuyerOrders(db, rayoId, "orders@example.com");
    assert.deepEqual(
      listed.map((order) => order.id),
      [later.orderId, guest.orderId],
    );
    assert.equal(listed[0]!.items[0]!.quantity, 2);
  });

  test("finds an order's lines by its status token at its own store only", async () => {
    const { token, variantId } = await placeOrder(rayoId, "lines@example.com");
    assert.deepEqual(await listOrderLinesByStatusToken(db, rayoId, token), [
      { variantId, quantity: 2 },
    ]);
    assert.deepEqual(
      await listOrderLinesByStatusToken(db, kickflipId, token),
      [],
    );
  });
});

describe("buyer addresses", () => {
  test("keeps one default, handing it on when the default is deleted", async () => {
    const { buyerId } = await signIn(rayoId, "addresses@example.com");
    const first = await saveBuyerAddress(db, rayoId, buyerId, {
      address,
      isDefault: false,
    });
    const second = await saveBuyerAddress(db, rayoId, buyerId, {
      address: { ...address, line1: "2 Main St" },
      isDefault: true,
    });
    assert.equal(first.status, "saved");
    assert.equal(second.status, "saved");
    if (first.status !== "saved" || second.status !== "saved") return;

    let listed = await listBuyerAddresses(db, rayoId, buyerId);
    assert.deepEqual(
      listed.map((row) => [row.id, row.isDefault, row.country]),
      [
        [second.id, true, "AE"],
        [first.id, false, "AE"],
      ],
    );

    assert.ok(await setDefaultBuyerAddress(db, rayoId, buyerId, first.id));
    assert.ok(await deleteBuyerAddress(db, rayoId, buyerId, first.id));
    listed = await listBuyerAddresses(db, rayoId, buyerId);
    assert.deepEqual(
      listed.map((row) => [row.id, row.isDefault]),
      [[second.id, true]],
    );
  });

  test("a buyer can't read or change another buyer's address", async () => {
    const owner = await signIn(rayoId, "mine@example.com");
    const other = await signIn(rayoId, "theirs@example.com");
    const saved = await saveBuyerAddress(db, rayoId, owner.buyerId, {
      address,
      isDefault: false,
    });
    if (saved.status !== "saved") throw new Error("Not saved.");

    assert.equal(
      await getBuyerAddress(db, rayoId, other.buyerId, saved.id),
      null,
    );
    assert.deepEqual(
      await saveBuyerAddress(db, rayoId, other.buyerId, {
        addressId: saved.id,
        address: { ...address, name: "Taken" },
        isDefault: true,
      }),
      { status: "missing" },
    );
    assert.equal(
      await deleteBuyerAddress(db, rayoId, other.buyerId, saved.id),
      false,
    );
    assert.equal(
      await setDefaultBuyerAddress(db, kickflipId, owner.buyerId, saved.id),
      false,
    );
    assert.equal(
      (await getBuyerAddress(db, rayoId, owner.buyerId, saved.id))?.name,
      "Ana Buyer",
    );
  });

  test("stops at the address limit", async () => {
    const { buyerId } = await signIn(rayoId, "many@example.com");
    for (let index = 0; index < maxBuyerAddresses; index++) {
      const result = await saveBuyerAddress(db, rayoId, buyerId, {
        address,
        isDefault: false,
      });
      assert.equal(result.status, "saved");
    }
    assert.deepEqual(
      await saveBuyerAddress(db, rayoId, buyerId, {
        address,
        isDefault: false,
      }),
      { status: "full" },
    );
    const defaults = await db
      .select()
      .from(schema.buyerAddresses)
      .where(
        and(
          eq(schema.buyerAddresses.buyerId, buyerId),
          eq(schema.buyerAddresses.isDefault, true),
        ),
      );
    assert.equal(defaults.length, 1);
  });
});
