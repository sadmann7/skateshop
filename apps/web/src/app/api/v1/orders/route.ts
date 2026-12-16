import { apiOrderStatuses, listApiOrders } from "@skateshop/db/api";
import * as z from "zod";

import {
  apiError,
  apiJson,
  authorizeApiRequest,
  parseApiPage,
} from "@/lib/api-request";
import { getDb } from "@/lib/db";

const status = z.enum(apiOrderStatuses).optional();

export async function GET(request: Request) {
  const auth = await authorizeApiRequest(request, "orders:read");
  if ("response" in auth) return auth.response;

  const { searchParams } = new URL(request.url);
  const page = parseApiPage(searchParams);
  const parsedStatus = status.safeParse(
    searchParams.get("status") ?? undefined,
  );
  if (!page || !parsedStatus.success) {
    return apiError(
      "invalid_request",
      `\`limit\` is 1 to 100, \`starting_after\` is an order ID, and \`status\` is one of ${apiOrderStatuses.join(", ")}.`,
    );
  }
  const result = await listApiOrders(await getDb(), auth.caller.storeId, {
    ...page,
    status: parsedStatus.data,
  });
  if (!result) {
    return apiError("invalid_request", "`starting_after` isn't an order.");
  }
  return apiJson({
    object: "list",
    data: result.data,
    has_more: result.hasMore,
  });
}
