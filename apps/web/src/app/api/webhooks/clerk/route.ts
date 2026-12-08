import type { NextRequest } from "next/server";

import { verifyWebhook } from "@clerk/nextjs/webhooks";
import {
  deleteClerkUser,
  mergeClerkUsers,
  upsertClerkUser,
} from "@skateshop/db/users";

import { handleClerkWebhookEvent } from "@/lib/clerk-webhook";
import { getDb } from "@/lib/db";

export async function POST(request: NextRequest) {
  let event: Awaited<ReturnType<typeof verifyWebhook>>;
  try {
    event = await verifyWebhook(request);
  } catch (error) {
    console.error("Clerk webhook verification failed", error);
    return new Response("Invalid signature", { status: 400 });
  }

  const db = await getDb();
  await handleClerkWebhookEvent(event, {
    upsertUser: (user) => upsertClerkUser(db, user),
    deleteUser: (id) => deleteClerkUser(db, id),
    mergeUsers: (merge) => mergeClerkUsers(db, merge),
  });

  return new Response(null, { status: 204 });
}
