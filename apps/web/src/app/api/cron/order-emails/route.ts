import type { NextRequest } from "next/server";

import { env } from "@skateshop/env/server";

import { deliverStaleOrderEmails } from "@/lib/order-email-delivery";

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const secret = env.CRON_SECRET;
  if (!secret) {
    console.error("CRON_SECRET is not set.");
    return new Response("Cron not configured", { status: 500 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  return Response.json(await deliverStaleOrderEmails());
}
