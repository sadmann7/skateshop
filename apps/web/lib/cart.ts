import * as z from "zod";

export const maxCartLines = 20;
export const maxLineQuantity = 99;

export interface CartLine {
  variantId: string;
  quantity: number;
}

export interface Cart {
  lines: CartLine[];
  checkoutSessionId: string | null;
}

export const emptyCart: Cart = { lines: [], checkoutSessionId: null };

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cookieSchema = z.object({
  l: z.array(z.tuple([z.string(), z.number()])).max(maxCartLines * 2),
  s: z.string().startsWith("cs_").max(255).optional(),
});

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
  return { lines, checkoutSessionId: parsed.data.s ?? null };
}

export function serializeCart(cart: Cart) {
  return JSON.stringify({
    l: cart.lines.map((line) => [line.variantId, line.quantity]),
    ...(cart.checkoutSessionId ? { s: cart.checkoutSessionId } : {}),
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

export function countCartItems(lines: CartLine[]) {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}
