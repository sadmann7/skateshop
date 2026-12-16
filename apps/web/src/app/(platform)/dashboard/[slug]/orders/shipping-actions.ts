"use server";

import { auth } from "@clerk/nextjs/server";
import { markOrderShipped } from "@skateshop/db/checkout";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import * as z from "zod";

import { getDb } from "@/lib/db";
import { deliverOrderEmails } from "@/lib/order-email-delivery";
import { requireOwnerStore } from "@/lib/owner-store";
import { scheduleWebhookDelivery } from "@/lib/webhook-delivery";

export interface MarkShippedState {
  error?: string;
  shippedAt?: number;
}

export interface BulkMarkShippedResult {
  error?: string;
  shippedIds?: string[];
  skippedIds?: string[];
}

function getText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

const maxTrackingLength = 100;
const maxBulkOrders = 100;

const shipments = z
  .array(
    z.object({
      orderId: z.uuid(),
      trackingNumber: z.string().trim().max(maxTrackingLength),
    }),
  )
  .min(1)
  .max(maxBulkOrders);

async function shipOrders(
  slug: string,
  orders: { orderId: string; trackingNumber: string }[],
  options: { onlyUnshipped?: boolean } = {},
) {
  const store = await requireOwnerStore(slug);
  const { userId } = await auth();
  if (!userId) return null;

  const db = await getDb();
  const shippedIds: string[] = [];
  const skippedIds: string[] = [];
  for (const order of orders) {
    const isShipped = await markOrderShipped(
      db,
      store.id,
      order.orderId,
      order.trackingNumber || null,
      userId,
      options,
    );
    (isShipped ? shippedIds : skippedIds).push(order.orderId);
  }

  if (shippedIds.length > 0) {
    scheduleWebhookDelivery();
    after(async () => {
      for (const orderId of shippedIds) {
        await deliverOrderEmails({ storeId: store.id, orderId }).catch(
          (error: unknown) => {
            console.error("Could not send the shipped email", error);
          },
        );
      }
    });
    revalidatePath(`/dashboard/${slug}/orders`, "layout");
  }
  return { shippedIds, skippedIds };
}

export async function markOrderShippedAction(
  slug: string,
  orderId: string,
  _state: MarkShippedState,
  formData: FormData,
): Promise<MarkShippedState> {
  if (!z.uuid().safeParse(orderId).success) {
    return { error: "This order doesn't exist." };
  }

  const trackingNumber = getText(formData, "trackingNumber").trim();
  if (trackingNumber.length > maxTrackingLength) {
    return {
      error: `Keep the tracking number to ${maxTrackingLength} characters.`,
    };
  }

  const result = await shipOrders(slug, [{ orderId, trackingNumber }]);
  if (!result) return { error: "Sign in again to ship this order." };
  if (result.shippedIds.length === 0) {
    return { error: "Only a paid order can be marked shipped." };
  }
  return { shippedAt: Date.now() };
}

export async function bulkMarkShippedAction(
  slug: string,
  orders: { orderId: string; trackingNumber: string }[],
): Promise<BulkMarkShippedResult> {
  const parsed = shipments.safeParse(orders);
  if (!parsed.success) {
    return {
      error: `Choose up to ${maxBulkOrders} orders, with tracking numbers of up to ${maxTrackingLength} characters.`,
    };
  }
  const result = await shipOrders(slug, parsed.data, { onlyUnshipped: true });
  if (!result) return { error: "Sign in again to ship these orders." };
  return result;
}
