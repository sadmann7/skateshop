import {
  type CheckoutVariant,
  getOrderBySession,
  listCheckoutVariants,
  listPendingHold,
} from "@skateshop/db/checkout";
import { env } from "@skateshop/env/server";
import { cookies } from "next/headers";

import type { Storefront } from "@/lib/storefront";

import {
  type Cart,
  countCartItems,
  getCartCookieName,
  parseCart,
  serializeCart,
} from "@/lib/cart";
import { releaseCheckoutSession } from "@/lib/checkout-sync";
import { getDb } from "@/lib/db";

const cartMaxAgeSeconds = 60 * 60 * 24 * 30;

export async function readCart(storeId: string) {
  const cookieStore = await cookies();
  return parseCart(cookieStore.get(getCartCookieName(storeId))?.value);
}

export async function writeCart(storeId: string, cart: Cart) {
  const cookieStore = await cookies();
  const name = getCartCookieName(storeId);
  if (cart.lines.length === 0 && !cart.checkout) {
    cookieStore.delete(name);
    return;
  }
  cookieStore.set(name, serializeCart(cart), {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
    maxAge: cartMaxAgeSeconds,
  });
}

export async function getCartCount(storeId: string) {
  return countCartItems((await readCart(storeId)).lines);
}

export async function listCartVariants(
  storefront: Pick<Storefront, "store" | "locale">,
  cart: Cart,
  variantIds: string[],
) {
  const db = await getDb();
  const [variants, hold] = await Promise.all([
    listCheckoutVariants(db, storefront.store, storefront.locale, variantIds),
    cart.checkout
      ? listPendingHold(db, storefront.store.id, cart.checkout)
      : [],
  ]);
  return variants.map((variant) => {
    const held = hold
      .filter((item) => item.variantId === variant.id)
      .reduce((sum, item) => sum + item.quantity, 0);
    return { ...variant, inventory: variant.inventory + held };
  });
}

export interface LoadedCartLine {
  variant: CheckoutVariant;
  quantity: number;
}

export async function loadCart(storefront: Storefront) {
  const cart = await readCart(storefront.store.id);
  const variants = await listCartVariants(
    storefront,
    cart,
    cart.lines.map((line) => line.variantId),
  );
  const lines: LoadedCartLine[] = cart.lines.flatMap((line) => {
    const variant = variants.find(
      (candidate) => candidate.id === line.variantId,
    );
    return variant ? [{ variant, quantity: line.quantity }] : [];
  });
  return { cart, lines };
}

export type CartCheckoutRelease =
  | { status: "none" | "released" | "open" | "failed" }
  | { status: "completed"; sessionId: string };

export async function releaseCartCheckout(
  storeId: string,
  cart: Cart,
): Promise<CartCheckoutRelease> {
  if (!cart.checkout) return { status: "none" };
  const { sessionId, orderId } = cart.checkout;
  const order = await getOrderBySession(await getDb(), storeId, sessionId);
  if (order?.id !== orderId) return { status: "none" };
  if (order.status === "canceled") return { status: "released" };
  if (order.status !== "pending") return { status: "completed", sessionId };

  const result = await releaseCheckoutSession(order.stripeAccountId, sessionId);
  if (result === "completed") return { status: "completed", sessionId };
  return { status: result ?? "failed" };
}
