"use server";

import {
  createWebhookEndpoint,
  deleteWebhookEndpoint,
  maxWebhookEndpoints,
  queueTestWebhook,
  resendWebhookDelivery,
  rotateWebhookSecret,
  setWebhookEndpointEnabled,
  subscribableWebhookEvents,
  updateWebhookEndpoint,
} from "@skateshop/db/webhooks";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";

import { getDb } from "@/lib/db";
import { requireStoreAccess } from "@/lib/store-access";
import {
  deliverDueWebhooks,
  isPrivateWebhookUrlAllowed,
} from "@/lib/webhook-delivery";
import { parseWebhookUrl } from "@/lib/webhook-url";

export interface EndpointFormState {
  errors?: { url?: string; events?: string; form?: string };
  savedAt?: number;
}

export interface WebhookActionResult {
  error?: string;
  message?: string;
}

const endpointInput = z.object({
  description: z
    .string()
    .trim()
    .max(100, "Keep the description to 100 characters."),
  events: z
    .array(z.enum(subscribableWebhookEvents))
    .min(1, "Choose at least one event to send."),
});

function readEndpointForm(formData: FormData) {
  const rawUrl = formData.get("url");
  const url = parseWebhookUrl(typeof rawUrl === "string" ? rawUrl : "", {
    allowPrivate: isPrivateWebhookUrlAllowed(),
  });
  const parsed = endpointInput.safeParse({
    description: formData.get("description") ?? "",
    events: formData.getAll("events"),
  });
  if ("error" in url || !parsed.success) {
    const fieldErrors = parsed.success
      ? {}
      : z.flattenError(parsed.error).fieldErrors;
    return {
      errors: {
        url: "error" in url ? url.error : undefined,
        events: fieldErrors.events?.[0],
        form: fieldErrors.description?.[0],
      },
    };
  }
  return {
    input: {
      url: url.url,
      description: parsed.data.description || null,
      events: parsed.data.events,
    },
  };
}

const endpointId = z.uuid();

function webhooksPath(slug: string) {
  return `/dashboard/${slug}/settings/developers/webhooks`;
}

export async function createEndpointAction(
  slug: string,
  _state: EndpointFormState,
  formData: FormData,
): Promise<EndpointFormState> {
  const store = await requireStoreAccess(slug, "developers");
  const form = readEndpointForm(formData);
  if (!form.input) return { errors: form.errors };

  const result = await createWebhookEndpoint(
    await getDb(),
    store.id,
    form.input,
  );
  if ("error" in result) {
    return {
      errors: {
        form: `A store can have ${maxWebhookEndpoints} endpoints. Delete one you no longer use first.`,
      },
    };
  }
  revalidatePath(webhooksPath(slug));
  redirect(`${webhooksPath(slug)}/${result.id}`);
}

export async function updateEndpointAction(
  slug: string,
  id: string,
  _state: EndpointFormState,
  formData: FormData,
): Promise<EndpointFormState> {
  const store = await requireStoreAccess(slug, "developers");
  if (!endpointId.safeParse(id).success) {
    return { errors: { form: "This endpoint doesn't exist." } };
  }
  const form = readEndpointForm(formData);
  if (!form.input) return { errors: form.errors };

  if (!(await updateWebhookEndpoint(await getDb(), store.id, id, form.input))) {
    return { errors: { form: "This endpoint doesn't exist." } };
  }
  revalidatePath(webhooksPath(slug), "layout");
  return { savedAt: Date.now() };
}

export async function setEndpointEnabledAction(
  slug: string,
  id: string,
  isEnabled: boolean,
): Promise<WebhookActionResult> {
  const store = await requireStoreAccess(slug, "developers");
  if (!endpointId.safeParse(id).success) {
    return { error: "This endpoint doesn't exist." };
  }
  await setWebhookEndpointEnabled(await getDb(), store.id, id, isEnabled);
  revalidatePath(webhooksPath(slug), "layout");
  return {};
}

export async function rotateSecretAction(
  slug: string,
  id: string,
): Promise<WebhookActionResult> {
  const store = await requireStoreAccess(slug, "developers");
  if (!endpointId.safeParse(id).success) {
    return { error: "This endpoint doesn't exist." };
  }
  await rotateWebhookSecret(await getDb(), store.id, id);
  revalidatePath(`${webhooksPath(slug)}/${id}`);
  return {};
}

export async function deleteEndpointAction(
  slug: string,
  id: string,
): Promise<WebhookActionResult> {
  const store = await requireStoreAccess(slug, "developers");
  if (!endpointId.safeParse(id).success) {
    return { error: "This endpoint doesn't exist." };
  }
  await deleteWebhookEndpoint(await getDb(), store.id, id);
  revalidatePath(webhooksPath(slug), "layout");
  redirect(webhooksPath(slug));
}

export async function sendTestEventAction(
  slug: string,
  id: string,
): Promise<WebhookActionResult> {
  const store = await requireStoreAccess(slug, "developers");
  if (!endpointId.safeParse(id).success) {
    return { error: "This endpoint doesn't exist." };
  }
  const deliveryId = await queueTestWebhook(await getDb(), store.id, id);
  if (!deliveryId) return { error: "This endpoint doesn't exist." };

  const result = await deliverDueWebhooks({ deliveryIds: [deliveryId] });
  revalidatePath(`${webhooksPath(slug)}/${id}`);
  if (result.attempted === 0) return { message: "Test event sent." };
  return result.succeeded > 0
    ? { message: "Test event delivered." }
    : { error: "The test event wasn't accepted. See the log for why." };
}

export async function resendDeliveryAction(
  slug: string,
  id: string,
  deliveryId: string,
): Promise<WebhookActionResult> {
  const store = await requireStoreAccess(slug, "developers");
  if (!z.uuid().safeParse(deliveryId).success) {
    return { error: "This delivery doesn't exist." };
  }
  if (!(await resendWebhookDelivery(await getDb(), store.id, deliveryId))) {
    return { error: "This delivery is being sent right now." };
  }
  const result = await deliverDueWebhooks({ deliveryIds: [deliveryId] });
  revalidatePath(`${webhooksPath(slug)}/${id}`);
  if (result.attempted === 0) return { message: "Delivery sent again." };
  return result.succeeded > 0
    ? { message: "Delivered." }
    : { error: "The delivery wasn't accepted. See the log for why." };
}
