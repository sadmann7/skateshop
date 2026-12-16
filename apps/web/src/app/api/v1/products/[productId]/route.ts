import { getApiProduct } from "@skateshop/db/api";

import {
  apiError,
  apiId,
  apiJson,
  authorizeApiRequest,
} from "@/lib/api-request";
import { getDb } from "@/lib/db";

export async function GET(
  request: Request,
  { params }: RouteContext<"/api/v1/products/[productId]">,
) {
  const auth = await authorizeApiRequest(request, "products:read");
  if ("response" in auth) return auth.response;

  const { productId } = await params;
  const product = apiId.safeParse(productId).success
    ? await getApiProduct(await getDb(), auth.caller.storeId, productId)
    : null;
  return product ? apiJson(product) : apiError("not_found");
}
