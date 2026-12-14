import { listAbandonedCartLines } from "@skateshop/db/store-alerts";
import { notFound, redirect } from "next/navigation";

import { addCartLine, capCartLines, type CartLine } from "@/lib/cart";
import { readCart, writeCart } from "@/lib/cart-cookie";
import { getDb } from "@/lib/db";
import { getStorefront } from "@/lib/storefront";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/s/[slug]/[locale]/cart/restore/[token]">,
) {
  const { slug, locale, token } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) notFound();

  const { store } = storefront;
  const cart = await readCart(store.id);
  if (cart.lines.length === 0) {
    const restored = await listAbandonedCartLines(
      await getDb(),
      store.id,
      token,
    );
    const lines = restored.reduce<CartLine[]>(
      (next, line) =>
        line.variantId
          ? addCartLine(next, line.variantId, line.quantity)
          : next,
      [],
    );
    if (lines.length > 0) {
      await writeCart(store.id, {
        ...cart,
        lines: capCartLines(lines, store.lineQuantityLimit),
      });
    }
  }
  redirect(storefront.href("/cart"));
}
