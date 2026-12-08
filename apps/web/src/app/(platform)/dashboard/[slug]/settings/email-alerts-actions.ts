"use server";

import {
  maxLowStockThreshold,
  updateStoreEmailAlerts,
} from "@skateshop/db/store-alerts";
import { revalidatePath } from "next/cache";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";

export interface EmailAlertsState {
  error?: string;
  savedAt?: number;
}

export async function updateEmailAlertsAction(
  slug: string,
  _state: EmailAlertsState,
  formData: FormData,
): Promise<EmailAlertsState> {
  const store = await requireOwnerStore(slug);
  const hasAbandonedCartReminders =
    formData.get("hasAbandonedCartReminders") === "true";
  const hasLowStockAlerts = formData.get("hasLowStockAlerts") === "true";
  const threshold = Number(formData.get("lowStockThreshold"));
  if (hasAbandonedCartReminders && store.country !== "us") {
    return { error: "Cart reminders are only for stores in the US." };
  }
  if (
    hasLowStockAlerts &&
    (!Number.isInteger(threshold) ||
      threshold < 1 ||
      threshold > maxLowStockThreshold)
  ) {
    return {
      error: `Pick a stock level from 1 to ${maxLowStockThreshold.toLocaleString("en")}.`,
    };
  }

  const isSaved = await updateStoreEmailAlerts(
    await getDb(),
    store.id,
    store.ownerId,
    {
      hasAbandonedCartReminders,
      lowStockThreshold: hasLowStockAlerts ? threshold : null,
    },
  );
  if (!isSaved) {
    return {
      error:
        "This store changed or was archived. Reload the page and try again.",
    };
  }

  revalidatePath(`/dashboard/${slug}/settings`);
  return { savedAt: Date.now() };
}
