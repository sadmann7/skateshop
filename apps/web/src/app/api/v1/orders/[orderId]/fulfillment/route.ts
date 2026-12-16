import { getApiOrder } from "@skateshop/db/api";
import { markOrderShipped } from "@skateshop/db/checkout";
import { after } from "next/server";
import * as z from "zod";

import {
  apiError,
  apiId,
  apiJson,
  authorizeApiRequest,
  readApiJson,
} from "@/lib/api-request";
import { getDb } from "@/lib/db";
import { deliverOrderEmails } from "@/lib/order-email-delivery";
import { scheduleWebhookDelivery } from "@/lib/webhook-delivery";

const fulfillment = z.object({
  tracking_number: z.string().trim().max(100).nullable().optional(),
});

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/v1/orders/[orderId]/fulfillment">,
) {
  const auth = await authorizeApiRequest(request, "orders:write");
  if ("response" in auth) return auth.response;
  const { storeId, actorId } = auth.caller;

  const { orderId } = await params;
  const db = await getDb();
  if (
    !apiId.safeParse(orderId).success ||
    !(await getApiOrder(db, storeId, orderId))
  ) {
    return apiError("not_found");
  }
  const body = await readApiJson(request, fulfillment);
  if (!body) {
    return apiError(
      "invalid_request",
      "Send `tracking_number` as a string of up to 100 characters, or null.",
    );
  }

  const isShipped = await markOrderShipped(
    db,
    storeId,
    orderId,
    body.tracking_number || null,
    actorId,
  );
  if (!isShipped) {
    return apiError(
      "invalid_request",
      "Only a paid or shipped order can be marked shipped.",
    );
  }
  scheduleWebhookDelivery();
  after(() =>
    deliverOrderEmails({ storeId, orderId }).catch((error: unknown) => {
      console.error("Could not send the shipped email", error);
    }),
  );
  return apiJson(await getApiOrder(db, storeId, orderId));
}
