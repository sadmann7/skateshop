import type { NextRequest } from "next/server";

import { verifyWebhook } from "@clerk/nextjs/webhooks";
import {
  deleteClerkUser,
  mergeClerkUsers,
  upsertClerkUser,
} from "@skateshop/db/users";

import { getDb } from "@/lib/db";

export async function POST(request: NextRequest) {
  let event: Awaited<ReturnType<typeof verifyWebhook>>;
  try {
    event = await verifyWebhook(request);
  } catch (error) {
    console.error("Clerk webhook verification failed", error);
    return new Response("Invalid signature", { status: 400 });
  }

  switch (event.type) {
    case "user.created":
    case "user.updated":
      await upsertClerkUser(await getDb(), event.data);
      break;
    case "user.deleted":
      if (event.data.id) await deleteClerkUser(await getDb(), event.data.id);
      break;
    case "user.merged":
      await mergeClerkUsers(await getDb(), event.data);
      break;
  }

  return new Response(null, { status: 204 });
}
