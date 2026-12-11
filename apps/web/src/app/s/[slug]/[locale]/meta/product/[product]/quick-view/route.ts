import { getTranslator } from "@/lib/i18n";
import {
  getLiveProductStock,
  getStorefront,
  getStoreProductBySlug,
  productPath,
} from "@/lib/storefront";
import { decodeSegment } from "@/lib/tenancy";

import type { QuickAddData } from "../../../../quick-add-options";

import {
  getBuyFormProps,
  withLiveStock,
} from "../../../../[product]/buy-form-props";

export async function GET(
  _request: Request,
  {
    params,
  }: RouteContext<"/s/[slug]/[locale]/meta/product/[product]/quick-view">,
) {
  const { slug, locale, product: rawProduct } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) return new Response(null, { status: 404 });

  const product = await getStoreProductBySlug(
    storefront.store,
    storefront.locale,
    decodeSegment(rawProduct),
  );
  if (!product) return new Response(null, { status: 404 });

  const stock = await getLiveProductStock(storefront.store.id, product.id);
  const t = getTranslator(storefront.locale);
  const data: QuickAddData = {
    href: storefront.href(productPath(product.slug)),
    buyForm: withLiveStock(getBuyFormProps(storefront, product, t), stock),
  };
  return Response.json(data, { headers: { "Cache-Control": "no-store" } });
}
