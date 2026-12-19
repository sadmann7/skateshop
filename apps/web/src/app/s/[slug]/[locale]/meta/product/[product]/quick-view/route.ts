import { getDb } from "@/lib/db";
import { getTranslator } from "@/lib/i18n";
import { limitStorefrontRequest } from "@/lib/rate-limit";
import {
  getLiveProductStock,
  getStorefront,
  getStoreProductBySlug,
  productPath,
} from "@/lib/storefront";
import { decodeSegment } from "@/lib/tenancy";

import type { QuickViewData } from "../../../../quick-view";

import {
  getBuyFormProps,
  withLiveStock,
} from "../../../../[product]/buy-form-props";

export async function GET(
  request: Request,
  {
    params,
  }: RouteContext<"/s/[slug]/[locale]/meta/product/[product]/quick-view">,
) {
  const { slug, locale, product: rawProduct } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) return new Response(null, { status: 404 });

  const limited = await limitStorefrontRequest(
    await getDb(),
    request.headers,
    storefront.store.id,
    "quick-view",
  );
  if (limited) return limited;

  const product = await getStoreProductBySlug(
    storefront.store,
    storefront.locale,
    decodeSegment(rawProduct),
  );
  if (!product) return new Response(null, { status: 404 });

  const stock = await getLiveProductStock(storefront.store.id, product.id);
  const t = getTranslator(storefront.locale);
  const data: QuickViewData = {
    href: storefront.href(productPath(product.slug)),
    buyForm: withLiveStock(getBuyFormProps(storefront, product, t), stock),
  };
  return Response.json(data, { headers: { "Cache-Control": "no-store" } });
}
