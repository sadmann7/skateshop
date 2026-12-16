import type { NextRequest } from "next/server";

import { deleteOldWebhookEvents } from "@skateshop/db/webhooks";
import { env } from "@skateshop/env/server";

import { getDb } from "@/lib/db";
import { deliverDueWebhooks } from "@/lib/webhook-delivery";

export const maxDuration = 60;

const maxBatches = 4;

export async function GET(request: NextRequest) {
  const secret = env.CRON_SECRET;
  if (!secret) {
    console.error("CRON_SECRET is not set.");
    return new Response("Cron not configured", { status: 500 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  let attempted = 0;
  let succeeded = 0;
  for (let batch = 0; batch < maxBatches; batch++) {
    const result = await deliverDueWebhooks({ limit: 25 });
    attempted += result.attempted;
    succeeded += result.succeeded;
    if (result.attempted < 25) break;
  }
  const deleted = await deleteOldWebhookEvents(await getDb());
  return Response.json({ attempted, succeeded, deletedEvents: deleted });
}
