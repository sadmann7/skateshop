"use server";

import { addOrderNote, maxOrderNoteLength } from "@skateshop/db/order-events";
import { revalidatePath } from "next/cache";
import * as z from "zod";

import { getDb } from "@/lib/db";
import { requireStoreAccess } from "@/lib/store-access";

export interface AddNoteState {
  error?: string;
  addedAt?: number;
}

export async function addOrderNoteAction(
  slug: string,
  orderId: string,
  _state: AddNoteState,
  formData: FormData,
): Promise<AddNoteState> {
  const store = await requireStoreAccess(slug, "orders");
  const { userId } = store;
  if (!z.uuid().safeParse(orderId).success) {
    return { error: "This order doesn't exist." };
  }

  const value = formData.get("note");
  const body = typeof value === "string" ? value.trim() : "";
  if (!body) return { error: "Write a note first." };
  if (body.length > maxOrderNoteLength) {
    return { error: `Keep the note to ${maxOrderNoteLength} characters.` };
  }

  const isAdded = await addOrderNote(await getDb(), store.id, orderId, {
    userId,
    body,
  });
  if (!isAdded) return { error: "This order doesn't exist." };

  revalidatePath(`/dashboard/${slug}/orders/${orderId}`);
  return { addedAt: Date.now() };
}
