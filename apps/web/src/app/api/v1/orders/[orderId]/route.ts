import { getApiOrder } from "@skateshop/db/api";

import {
  apiError,
  apiId,
  apiJson,
  authorizeApiRequest,
} from "@/lib/api-request";
import { getDb } from "@/lib/db";

export async function GET(
  request: Request,
  { params }: RouteContext<"/api/v1/orders/[orderId]">,
) {
  const auth = await authorizeApiRequest(request, "orders:read");
  if ("response" in auth) return auth.response;

  const { orderId } = await params;
  const order = apiId.safeParse(orderId).success
    ? await getApiOrder(await getDb(), auth.caller.storeId, orderId)
    : null;
  return order ? apiJson(order) : apiError("not_found");
}
