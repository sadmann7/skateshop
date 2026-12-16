import { saveInventory } from "@skateshop/db/inventory";
import * as z from "zod";

import {
  apiError,
  apiId,
  apiJson,
  authorizeApiRequest,
  readApiJson,
} from "@/lib/api-request";
import { cacheTags, expireTag } from "@/lib/cache-tags";
import { maxInventory } from "@/lib/catalog-limits";
import { getDb } from "@/lib/db";
import { scheduleWebhookDelivery } from "@/lib/webhook-delivery";

const adjustment = z.object({
  change: z
    .number()
    .int()
    .min(-maxInventory)
    .max(maxInventory)
    .refine((change) => change !== 0),
});

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/v1/variants/[variantId]/inventory">,
) {
  const auth = await authorizeApiRequest(request, "products:write");
  if ("response" in auth) return auth.response;
  const { storeId } = auth.caller;

  const { variantId } = await params;
  if (!apiId.safeParse(variantId).success) return apiError("not_found");
  const body = await readApiJson(request, adjustment);
  if (!body) {
    return apiError(
      "invalid_request",
      `Send \`change\` as a whole number other than 0, up to ${maxInventory} either way.`,
    );
  }

  const [result] = await saveInventory(await getDb(), storeId, [
    { variantId, inventory: { loaded: 0, value: body.change } },
  ]);
  if (!result || result.error === "not-found") return apiError("not_found");
  if (result.error) return apiError("insufficient_stock");

  expireTag(cacheTags.store(storeId));
  scheduleWebhookDelivery();
  return apiJson({
    object: "variant",
    id: variantId,
    inventory: result.inventory,
  });
}
