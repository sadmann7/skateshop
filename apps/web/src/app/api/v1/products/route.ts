import { listApiProducts } from "@skateshop/db/api";

import {
  apiError,
  apiJson,
  authorizeApiRequest,
  parseApiPage,
} from "@/lib/api-request";
import { getDb } from "@/lib/db";

export async function GET(request: Request) {
  const auth = await authorizeApiRequest(request, "products:read");
  if ("response" in auth) return auth.response;

  const page = parseApiPage(new URL(request.url).searchParams);
  if (!page) {
    return apiError(
      "invalid_request",
      "`limit` is 1 to 100 and `starting_after` is a product ID.",
    );
  }
  const result = await listApiProducts(
    await getDb(),
    auth.caller.storeId,
    page,
  );
  if (!result) {
    return apiError("invalid_request", "`starting_after` isn't a product.");
  }
  return apiJson({
    object: "list",
    data: result.data,
    has_more: result.hasMore,
  });
}
