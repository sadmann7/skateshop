import * as z from "zod";

import {
  maxCartEmailLength,
  maxCartLines,
  maxLineQuantity,
} from "./cart-limits.ts";

export interface CartLine {
  variantId: string;
  quantity: number;
}

export interface CartCheckout {
  sessionId: string;
  orderId: string;
}

export interface Cart {
  lines: CartLine[];
  checkout: CartCheckout | null;
  email: string | null;
  wantsReminder: boolean;
  discountCodeId: string | null;
  giftCardId: string | null;
}

export const emptyCart: Cart = {
  lines: [],
  checkout: null,
  email: null,
  wantsReminder: false,
  discountCodeId: null,
  giftCardId: null,
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cookieSchema = z.object({
  l: z.array(z.tuple([z.string(), z.number()])).max(maxCartLines * 2),
  s: z.string().startsWith("cs_").max(255).optional(),
  o: z.string().regex(uuidPattern).optional(),
  e: z.string().max(maxCartEmailLength).optional(),
  r: z.literal(1).optional(),
  d: z.string().regex(uuidPattern).optional(),
  g: z.string().regex(uuidPattern).optional(),
});

const emailSchema = z.email().max(maxCartEmailLength);

/** Trims a buyer's email and returns it when it's valid, or null. */
export function parseCartEmail(value: string) {
  const parsed = emailSchema.safeParse(value.trim());
  return parsed.success ? parsed.data : null;
}

export function isVariantId(value: string) {
  return uuidPattern.test(value);
}

export function getCartCookieName(storeId: string) {
  return `cart_${storeId}`;
}

export function clampQuantity(quantity: number) {
  if (!Number.isFinite(quantity)) return 0;
  return Math.min(Math.max(Math.trunc(quantity), 0), maxLineQuantity);
}

export function parseCart(value: string | undefined): Cart {
  if (!value) return emptyCart;

  let json: unknown;
  try {
    json = JSON.parse(value);
  } catch {
    return emptyCart;
  }
  const parsed = cookieSchema.safeParse(json);
  if (!parsed.success) return emptyCart;

  let lines: CartLine[] = [];
  for (const [variantId, quantity] of parsed.data.l) {
    if (isVariantId(variantId)) {
      lines = addCartLine(lines, variantId.toLowerCase(), quantity);
    }
  }
  const {
    s: sessionId,
    o: orderId,
    e: email,
    r: wantsReminder,
    d: discountCodeId,
    g: giftCardId,
  } = parsed.data;
  return {
    lines,
    checkout:
      sessionId && orderId
        ? { sessionId, orderId: orderId.toLowerCase() }
        : null,
    email: email ?? null,
    wantsReminder: wantsReminder === 1,
    discountCodeId: discountCodeId?.toLowerCase() ?? null,
    giftCardId: giftCardId?.toLowerCase() ?? null,
  };
}

export function serializeCart(cart: Cart) {
  return JSON.stringify({
    l: cart.lines.map((line) => [line.variantId, line.quantity]),
    ...(cart.checkout
      ? { s: cart.checkout.sessionId, o: cart.checkout.orderId }
      : {}),
    ...(cart.email ? { e: cart.email } : {}),
    ...(cart.wantsReminder ? { r: 1 } : {}),
    ...(cart.discountCodeId ? { d: cart.discountCodeId } : {}),
    ...(cart.giftCardId ? { g: cart.giftCardId } : {}),
  });
}

export function setCartLine(
  lines: CartLine[],
  variantId: string,
  quantity: number,
): CartLine[] {
  const nextQuantity = clampQuantity(quantity);
  const index = lines.findIndex((line) => line.variantId === variantId);
  if (index === -1) {
    if (nextQuantity === 0 || lines.length >= maxCartLines) return lines;
    return [...lines, { variantId, quantity: nextQuantity }];
  }
  if (nextQuantity === 0) return lines.filter((_, i) => i !== index);
  return lines.map((line, i) =>
    i === index ? { variantId, quantity: nextQuantity } : line,
  );
}

export function addCartLine(
  lines: CartLine[],
  variantId: string,
  quantity: number,
) {
  const current =
    lines.find((line) => line.variantId === variantId)?.quantity ?? 0;
  return setCartLine(lines, variantId, current + clampQuantity(quantity));
}

/** Lowers each line to a store's limit per item, returning the same lines when none is over it. */
export function capCartLines(lines: CartLine[], limit: number) {
  if (lines.every((line) => line.quantity <= limit)) return lines;
  return lines.map((line) =>
    line.quantity > limit ? { ...line, quantity: limit } : line,
  );
}

export function countCartItems(lines: CartLine[]) {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}
