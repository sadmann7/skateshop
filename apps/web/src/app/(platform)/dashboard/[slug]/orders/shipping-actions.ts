"use server";

import { auth } from "@clerk/nextjs/server";
import { markOrderShipped } from "@skateshop/db/checkout";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import * as z from "zod";

import { getDb } from "@/lib/db";
import { deliverOrderEmails } from "@/lib/order-email-delivery";
import { requireOwnerStore } from "@/lib/owner-store";

export interface MarkShippedState {
  error?: string;
  shippedAt?: number;
}

function getText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

const maxTrackingLength = 100;

export async function markOrderShippedAction(
  slug: string,
  orderId: string,
  _state: MarkShippedState,
  formData: FormData,
): Promise<MarkShippedState> {
  const store = await requireOwnerStore(slug);
  const { userId } = await auth();
  if (!userId) return { error: "Sign in again to ship this order." };
  if (!z.uuid().safeParse(orderId).success) {
    return { error: "This order doesn't exist." };
  }

  const trackingNumber = getText(formData, "trackingNumber").trim();
  if (trackingNumber.length > maxTrackingLength) {
    return {
      error: `Keep the tracking number to ${maxTrackingLength} characters.`,
    };
  }

  const isShipped = await markOrderShipped(
    await getDb(),
    store.id,
    orderId,
    trackingNumber || null,
    userId,
  );
  if (!isShipped) {
    return { error: "Only a paid order can be marked shipped." };
  }

  after(() =>
    deliverOrderEmails({ storeId: store.id, orderId }).catch((error) => {
      console.error("Could not send the shipped email", error);
    }),
  );
  revalidatePath(`/dashboard/${slug}/orders`, "layout");
  return { shippedAt: Date.now() };
}
