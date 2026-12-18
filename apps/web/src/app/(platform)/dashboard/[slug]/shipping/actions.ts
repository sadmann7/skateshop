"use server";

import {
  addShippingRate,
  removeShippingRate,
  updateShippingRate,
} from "@skateshop/db/shipping";
import { revalidatePath } from "next/cache";
import * as z from "zod";

import { getDb } from "@/lib/db";
import { getStoreLanguages } from "@/lib/locales";
import { parsePrice } from "@/lib/product-form";
import { requireStoreAccess } from "@/lib/store-access";

export interface ShippingRateFormState {
  errors?: Partial<Record<"name" | "amount" | "form", string>>;
  savedAt?: number;
}

function getText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

const maxNameLength = 60;

function parseRate(
  formData: FormData,
  store: { currency: string; defaultLocale: string; locales: string[] },
) {
  const name = getText(formData, "name").trim();
  const translations = Object.fromEntries(
    getStoreLanguages(store)
      .slice(1)
      .map(({ locale }) => [
        locale,
        getText(formData, `name-${locale}`).trim(),
      ]),
  );
  const amount = parsePrice(getText(formData, "amount"), store.currency);
  const kind = getText(formData, "kind") === "pickup" ? "pickup" : "delivery";

  const errors: NonNullable<ShippingRateFormState["errors"]> = {};
  if (!name) errors.name = "Name the rate, such as Standard.";
  else if (name.length > maxNameLength) {
    errors.name = `Keep the name to ${maxNameLength} characters.`;
  }
  if (amount === null) errors.amount = "Enter a price, such as 4.99 or 0.";
  if (
    Object.values(translations).some(
      (translation) => translation.length > maxNameLength,
    )
  ) {
    errors.form = `Keep each name to ${maxNameLength} characters.`;
  }
  if (amount === null || Object.keys(errors).length > 0) {
    return { errors, rate: null };
  }
  return {
    errors: null,
    rate: { name, amount, kind, translations } as const,
  };
}

export async function addShippingRateAction(
  slug: string,
  _state: ShippingRateFormState,
  formData: FormData,
): Promise<ShippingRateFormState> {
  const store = await requireStoreAccess(slug, "shipping");
  const { errors, rate } = parseRate(formData, store);
  if (!rate) return { errors };

  const isAdded = await addShippingRate(await getDb(), store.id, rate);
  if (!isAdded) {
    return {
      errors: {
        form: "Stripe Checkout offers up to five rates. Remove one first.",
      },
    };
  }

  revalidatePath(`/dashboard/${slug}/shipping`);
  return { savedAt: Date.now() };
}

export async function updateShippingRateAction(
  slug: string,
  rateId: string,
  _state: ShippingRateFormState,
  formData: FormData,
): Promise<ShippingRateFormState> {
  const store = await requireStoreAccess(slug, "shipping");
  if (!z.uuid().safeParse(rateId).success) {
    return { errors: { form: "This rate no longer exists." } };
  }
  const { errors, rate } = parseRate(formData, store);
  if (!rate) return { errors };

  const isUpdated = await updateShippingRate(
    await getDb(),
    store.id,
    rateId,
    rate,
  );
  if (!isUpdated) {
    return {
      errors: { form: "This rate no longer exists. Reload the page." },
    };
  }

  revalidatePath(`/dashboard/${slug}/shipping`);
  return { savedAt: Date.now() };
}

export async function removeShippingRateAction(slug: string, rateId: string) {
  const store = await requireStoreAccess(slug, "shipping");
  if (!z.uuid().safeParse(rateId).success) return;

  await removeShippingRate(await getDb(), store.id, rateId);
  revalidatePath(`/dashboard/${slug}/shipping`);
}
