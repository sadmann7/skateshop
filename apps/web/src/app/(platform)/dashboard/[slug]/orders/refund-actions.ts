"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import * as z from "zod";

import { refundOrder, type RefundOrderResult } from "@/lib/order-refunds";
import { requireOwnerStore } from "@/lib/owner-store";
import { getRefundItems, maxRefundReasonLength } from "@/lib/refunds";
import { scheduleWebhookDelivery } from "@/lib/webhook-delivery";

export interface RefundState {
  error?: string;
  canRetry?: boolean;
  refundedAt?: number;
}

const refundErrors: Record<Exclude<RefundOrderResult, "refunded">, string> = {
  missing: "This order doesn't exist.",
  "not-refundable":
    "Only a paid order that isn't fully refunded can be refunded.",
  shipped: "A shipped order can't be canceled. Refund it instead.",
  nothing: "Choose at least one item to refund.",
  "too-many": "That's more than is left to refund. Reload to see the latest.",
  changed:
    "What's left to refund changed since you opened this. Reload to see the latest.",
  declined:
    "Stripe declined the refund. Check the balance in your Stripe Dashboard and try again.",
};

const refundForm = z.object({
  requestId: z.uuid(),
  mode: z.enum(["full", "items", "cancel"]),
  reason: z.string().trim().max(maxRefundReasonLength),
  restock: z.boolean(),
  expectedAmount: z.coerce.number().int().min(0),
  items: z.array(
    z.object({
      orderItemId: z.uuid(),
      quantity: z.number().int().min(0).max(10_000),
    }),
  ),
});

export async function refundOrderAction(
  slug: string,
  orderId: string,
  _state: RefundState,
  formData: FormData,
): Promise<RefundState> {
  const store = await requireOwnerStore(slug);
  const { userId } = await auth();
  if (!z.uuid().safeParse(orderId).success) {
    return { error: refundErrors.missing };
  }

  const parsed = refundForm.safeParse({
    requestId: formData.get("requestId"),
    mode: formData.get("mode"),
    reason: formData.get("reason") ?? "",
    restock: formData.get("restock") === "on",
    expectedAmount: formData.get("expectedAmount"),
    items: getRefundItems(formData),
  });
  if (!parsed.success) {
    return {
      error: `Check the form and try again. Keep the reason to ${maxRefundReasonLength} characters.`,
    };
  }

  const { requestId, mode, reason, restock, expectedAmount, items } =
    parsed.data;
  let result: RefundOrderResult;
  try {
    result = await refundOrder(store.id, orderId, {
      id: requestId,
      mode: mode === "items" ? "items" : "full",
      items,
      reason: reason || null,
      restock,
      cancel: mode === "cancel",
      createdBy: userId,
      expectedAmount,
    });
  } catch (error) {
    console.error(`Could not refund order ${orderId}`, error);
    return {
      error:
        "Couldn't reach Stripe. Try again: the same refund won't be made twice.",
      canRetry: true,
    };
  }
  scheduleWebhookDelivery();
  if (result !== "refunded") return { error: refundErrors[result] };

  revalidatePath(`/dashboard/${slug}/orders`, "layout");
  return { refundedAt: Date.now() };
}
