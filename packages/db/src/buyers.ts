import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import {
  createHash,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";

import type { Database } from "./index.ts";

import {
  buyerAddresses,
  buyers,
  buyerSessions,
  buyerSignInCodes,
  orderItems,
  orders,
  productImages,
  type ShippingAddress,
  variants,
} from "./schema/index.ts";

export const buyerSignInCodeLength = 6;
export const buyerSignInCodeTtlSeconds = 10 * 60;
export const maxBuyerSignInCodeAttempts = 5;
export const buyerSessionTtlSeconds = 30 * 24 * 60 * 60;
export const maxBuyerAddresses = 10;
export const maxBuyerOrders = 50;

const sessionTokenPattern = /^[\w-]{43}$/;
const signInCodePattern = /^\d{6}$/;

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function hashSignInCode(storeId: string, email: string, code: string) {
  return hash(`${storeId}:${email}:${code}`);
}

function isSameHash(a: string, b: string) {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Lowercases and trims an email, the form buyer accounts and sign-in codes are keyed by. */
export function normalizeBuyerEmail(email: string) {
  return email.trim().toLowerCase();
}

/** Replaces any earlier sign-in code for an email at a store with a new one, and returns the code to email to the buyer. */
export async function createBuyerSignInCode(
  db: Database,
  storeId: string,
  email: string,
) {
  const normalized = normalizeBuyerEmail(email);
  const code = String(randomInt(0, 10 ** buyerSignInCodeLength)).padStart(
    buyerSignInCodeLength,
    "0",
  );
  const values = {
    codeHash: hashSignInCode(storeId, normalized, code),
    attempts: 0,
    expiresAt: sql`now() + make_interval(secs => ${buyerSignInCodeTtlSeconds})`,
    createdAt: sql`now()`,
  };
  await db
    .insert(buyerSignInCodes)
    .values({ storeId, email: normalized, ...values })
    .onConflictDoUpdate({
      target: [buyerSignInCodes.storeId, buyerSignInCodes.email],
      set: values,
    });
  await db
    .delete(buyerSignInCodes)
    .where(lte(buyerSignInCodes.expiresAt, sql`now() - interval '1 day'`));
  return code;
}

export type BuyerSignInResult =
  | { status: "signedIn"; buyerId: string; token: string; expiresAt: Date }
  | { status: "invalid" | "expired" };

/** Checks a sign-in code and, when it matches, creates the store's account for that email if it has none and opens a session. */
export async function verifyBuyerSignInCode(
  db: Database,
  storeId: string,
  email: string,
  code: string,
): Promise<BuyerSignInResult> {
  const normalized = normalizeBuyerEmail(email);
  const trimmedCode = code.replace(/\s/g, "");
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({
        id: buyerSignInCodes.id,
        codeHash: buyerSignInCodes.codeHash,
        attempts: buyerSignInCodes.attempts,
        isExpired: sql<boolean>`${buyerSignInCodes.expiresAt} <= now()`,
      })
      .from(buyerSignInCodes)
      .where(
        and(
          eq(buyerSignInCodes.storeId, storeId),
          eq(buyerSignInCodes.email, normalized),
        ),
      )
      .for("update");
    if (!row) return { status: "invalid" };
    if (row.isExpired || row.attempts >= maxBuyerSignInCodeAttempts) {
      await tx.delete(buyerSignInCodes).where(eq(buyerSignInCodes.id, row.id));
      return { status: "expired" };
    }

    const isMatch =
      signInCodePattern.test(trimmedCode) &&
      isSameHash(
        row.codeHash,
        hashSignInCode(storeId, normalized, trimmedCode),
      );
    if (!isMatch) {
      await tx
        .update(buyerSignInCodes)
        .set({ attempts: row.attempts + 1 })
        .where(eq(buyerSignInCodes.id, row.id));
      return { status: "invalid" };
    }

    await tx.delete(buyerSignInCodes).where(eq(buyerSignInCodes.id, row.id));
    const [buyer] = await tx
      .insert(buyers)
      .values({ storeId, email: normalized, lastSignInAt: sql`now()` })
      .onConflictDoUpdate({
        target: [buyers.storeId, buyers.email],
        set: { lastSignInAt: sql`now()` },
      })
      .returning({ id: buyers.id });
    if (!buyer) throw new Error("Could not create a buyer account.");

    await tx
      .delete(buyerSessions)
      .where(
        and(
          eq(buyerSessions.buyerId, buyer.id),
          lte(buyerSessions.expiresAt, sql`now()`),
        ),
      );
    const token = randomBytes(32).toString("base64url");
    const [session] = await tx
      .insert(buyerSessions)
      .values({
        storeId,
        buyerId: buyer.id,
        tokenHash: hash(token),
        expiresAt: sql`now() + make_interval(secs => ${buyerSessionTtlSeconds})`,
      })
      .returning({ expiresAt: buyerSessions.expiresAt });
    if (!session) throw new Error("Could not open a buyer session.");
    return {
      status: "signedIn",
      buyerId: buyer.id,
      token,
      expiresAt: session.expiresAt,
    };
  });
}

/** Loads the signed-in buyer of a store from a session token, or null when the token is unknown, expired or belongs to another store. */
export async function getBuyerBySession(
  db: Database,
  storeId: string,
  token: string | undefined,
) {
  if (!token || !sessionTokenPattern.test(token)) return null;
  const [buyer] = await db
    .select({
      id: buyers.id,
      email: buyers.email,
      stripeAccountId: buyers.stripeAccountId,
      stripeCustomerId: buyers.stripeCustomerId,
    })
    .from(buyerSessions)
    .innerJoin(
      buyers,
      and(
        eq(buyers.id, buyerSessions.buyerId),
        eq(buyers.storeId, buyerSessions.storeId),
      ),
    )
    .where(
      and(
        eq(buyerSessions.tokenHash, hash(token)),
        eq(buyerSessions.storeId, storeId),
        gt(buyerSessions.expiresAt, sql`now()`),
      ),
    );
  return buyer ?? null;
}

export type SignedInBuyer = NonNullable<
  Awaited<ReturnType<typeof getBuyerBySession>>
>;

export async function deleteBuyerSession(
  db: Database,
  storeId: string,
  token: string,
) {
  if (!sessionTokenPattern.test(token)) return;
  await db
    .delete(buyerSessions)
    .where(
      and(
        eq(buyerSessions.tokenHash, hash(token)),
        eq(buyerSessions.storeId, storeId),
      ),
    );
}

/** Remembers the Stripe customer that holds a buyer's email and address on the store's connected account. */
export async function setBuyerStripeCustomer(
  db: Database,
  storeId: string,
  buyerId: string,
  stripe: { accountId: string; customerId: string },
) {
  await db
    .update(buyers)
    .set({
      stripeAccountId: stripe.accountId,
      stripeCustomerId: stripe.customerId,
    })
    .where(and(eq(buyers.id, buyerId), eq(buyers.storeId, storeId)));
}

function buyerOrdersOf(storeId: string, email: string) {
  return and(
    eq(orders.storeId, storeId),
    sql`lower(${orders.email}) = ${normalizeBuyerEmail(email)}`,
    ne(orders.status, "pending"),
    or(ne(orders.status, "canceled"), isNotNull(orders.paidAt)),
  );
}

/** Lists a store's paid orders, newest first, whose checkout email matches the buyer's verified email, including ones placed as a guest. */
export async function listBuyerOrders(
  db: Database,
  storeId: string,
  email: string,
) {
  const rows = await db
    .select({
      id: orders.id,
      statusToken: orders.statusToken,
      status: orders.status,
      currency: orders.currency,
      total: orders.total,
      refundedAmount: orders.refundedAmount,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .where(buyerOrdersOf(storeId, email))
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(maxBuyerOrders);
  if (rows.length === 0) return [];

  const items = await db
    .select({
      orderId: orderItems.orderId,
      productId: variants.productId,
      productName: orderItems.productName,
      variantName: orderItems.variantName,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .leftJoin(
      variants,
      and(
        eq(variants.id, orderItems.variantId),
        eq(variants.storeId, orderItems.storeId),
      ),
    )
    .where(
      and(
        eq(orderItems.storeId, storeId),
        inArray(
          orderItems.orderId,
          rows.map((row) => row.id),
        ),
      ),
    )
    .orderBy(asc(orderItems.productName), asc(orderItems.variantName));

  const productIds = [
    ...new Set(
      items.flatMap((item) => (item.productId ? [item.productId] : [])),
    ),
  ];
  const images =
    productIds.length === 0
      ? []
      : await db
          .select({
            productId: productImages.productId,
            url: productImages.url,
          })
          .from(productImages)
          .where(
            and(
              eq(productImages.storeId, storeId),
              inArray(productImages.productId, productIds),
            ),
          )
          .orderBy(asc(productImages.position), asc(productImages.createdAt));
  const imageByProduct = new Map<string, string>();
  for (const image of images) {
    if (!imageByProduct.has(image.productId)) {
      imageByProduct.set(image.productId, image.url);
    }
  }

  return rows.map((row) => ({
    ...row,
    items: items
      .filter((item) => item.orderId === row.id)
      .map((item) => ({
        productName: item.productName,
        variantName: item.variantName,
        quantity: item.quantity,
        imageUrl: item.productId
          ? (imageByProduct.get(item.productId) ?? null)
          : null,
      })),
  }));
}

export type BuyerOrderSummary = Awaited<
  ReturnType<typeof listBuyerOrders>
>[number];

/** Lists the variants and quantities of a store's order found by its status token, for putting them back in a cart. */
export async function listOrderLinesByStatusToken(
  db: Database,
  storeId: string,
  statusToken: string,
) {
  return db
    .select({
      variantId: orderItems.variantId,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .innerJoin(
      orders,
      and(
        eq(orders.id, orderItems.orderId),
        eq(orders.storeId, orderItems.storeId),
      ),
    )
    .where(
      and(
        eq(orders.storeId, storeId),
        eq(orders.statusToken, statusToken),
        isNotNull(orderItems.variantId),
      ),
    )
    .orderBy(asc(orderItems.productName), asc(orderItems.variantName));
}

export type BuyerAddressInput = ShippingAddress;

const addressColumns = {
  id: buyerAddresses.id,
  name: buyerAddresses.name,
  line1: buyerAddresses.line1,
  line2: buyerAddresses.line2,
  city: buyerAddresses.city,
  state: buyerAddresses.state,
  postalCode: buyerAddresses.postalCode,
  country: buyerAddresses.country,
  isDefault: buyerAddresses.isDefault,
};

function addressesOf(storeId: string, buyerId: string) {
  return and(
    eq(buyerAddresses.storeId, storeId),
    eq(buyerAddresses.buyerId, buyerId),
  );
}

/** Lists a buyer's saved addresses, the default one first. */
export async function listBuyerAddresses(
  db: Database,
  storeId: string,
  buyerId: string,
) {
  return db
    .select(addressColumns)
    .from(buyerAddresses)
    .where(addressesOf(storeId, buyerId))
    .orderBy(desc(buyerAddresses.isDefault), asc(buyerAddresses.createdAt));
}

export type SavedBuyerAddress = Awaited<
  ReturnType<typeof listBuyerAddresses>
>[number];

export async function getBuyerAddress(
  db: Database,
  storeId: string,
  buyerId: string,
  addressId: string,
) {
  const [address] = await db
    .select(addressColumns)
    .from(buyerAddresses)
    .where(
      and(addressesOf(storeId, buyerId), eq(buyerAddresses.id, addressId)),
    );
  return address ?? null;
}

function toAddressRow(address: BuyerAddressInput) {
  return {
    name: address.name,
    line1: address.line1,
    line2: address.line2 || null,
    city: address.city,
    state: address.state || null,
    postalCode: address.postalCode,
    country: address.country.toUpperCase(),
  };
}

/** Adds a buyer's address, or changes one when `addressId` is given. The first address, and one saved with `isDefault`, becomes the default. */
export async function saveBuyerAddress(
  db: Database,
  storeId: string,
  buyerId: string,
  input: { addressId?: string; address: BuyerAddressInput; isDefault: boolean },
): Promise<{ status: "saved"; id: string } | { status: "full" | "missing" }> {
  return db.transaction(async (tx) => {
    await tx
      .select({ id: buyers.id })
      .from(buyers)
      .where(and(eq(buyers.id, buyerId), eq(buyers.storeId, storeId)))
      .for("update");
    const [existing] = await tx
      .select({ total: count() })
      .from(buyerAddresses)
      .where(addressesOf(storeId, buyerId));
    const total = existing?.total ?? 0;
    if (!input.addressId && total >= maxBuyerAddresses) {
      return { status: "full" };
    }
    if (input.addressId) {
      const [found] = await tx
        .select({ id: buyerAddresses.id })
        .from(buyerAddresses)
        .where(
          and(
            addressesOf(storeId, buyerId),
            eq(buyerAddresses.id, input.addressId),
          ),
        );
      if (!found) return { status: "missing" };
    }

    const isDefault = input.isDefault || total === 0;
    if (isDefault) {
      await tx
        .update(buyerAddresses)
        .set({ isDefault: false })
        .where(
          and(
            addressesOf(storeId, buyerId),
            eq(buyerAddresses.isDefault, true),
          ),
        );
    }

    const values = toAddressRow(input.address);
    if (input.addressId) {
      const [updated] = await tx
        .update(buyerAddresses)
        .set({ ...values, ...(isDefault ? { isDefault: true } : {}) })
        .where(
          and(
            addressesOf(storeId, buyerId),
            eq(buyerAddresses.id, input.addressId),
          ),
        )
        .returning({ id: buyerAddresses.id });
      if (!updated) throw new Error("Could not update a buyer address.");
      return { status: "saved", id: updated.id };
    }

    const [created] = await tx
      .insert(buyerAddresses)
      .values({ storeId, buyerId, ...values, isDefault })
      .returning({ id: buyerAddresses.id });
    if (!created) throw new Error("Could not save a buyer address.");
    return { status: "saved", id: created.id };
  });
}

/** Makes one of a buyer's addresses the default. */
export async function setDefaultBuyerAddress(
  db: Database,
  storeId: string,
  buyerId: string,
  addressId: string,
) {
  return db.transaction(async (tx) => {
    const [address] = await tx
      .select({ id: buyerAddresses.id })
      .from(buyerAddresses)
      .where(
        and(addressesOf(storeId, buyerId), eq(buyerAddresses.id, addressId)),
      )
      .for("update");
    if (!address) return false;
    await tx
      .update(buyerAddresses)
      .set({ isDefault: false })
      .where(
        and(addressesOf(storeId, buyerId), eq(buyerAddresses.isDefault, true)),
      );
    await tx
      .update(buyerAddresses)
      .set({ isDefault: true })
      .where(eq(buyerAddresses.id, address.id));
    return true;
  });
}

/** Deletes one of a buyer's addresses, handing the default to the oldest one left. */
export async function deleteBuyerAddress(
  db: Database,
  storeId: string,
  buyerId: string,
  addressId: string,
) {
  return db.transaction(async (tx) => {
    const [deleted] = await tx
      .delete(buyerAddresses)
      .where(
        and(addressesOf(storeId, buyerId), eq(buyerAddresses.id, addressId)),
      )
      .returning({ isDefault: buyerAddresses.isDefault });
    if (!deleted) return false;
    if (deleted.isDefault) {
      const [next] = await tx
        .select({ id: buyerAddresses.id })
        .from(buyerAddresses)
        .where(addressesOf(storeId, buyerId))
        .orderBy(asc(buyerAddresses.createdAt))
        .limit(1);
      if (next) {
        await tx
          .update(buyerAddresses)
          .set({ isDefault: true })
          .where(eq(buyerAddresses.id, next.id));
      }
    }
    return true;
  });
}
