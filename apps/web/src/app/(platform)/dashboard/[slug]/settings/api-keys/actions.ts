"use server";

import { auth } from "@clerk/nextjs/server";
import {
  apiKeyScopes,
  createApiKey,
  maxActiveApiKeys,
  revokeApiKey,
} from "@skateshop/db/api-keys";
import { revalidatePath } from "next/cache";
import * as z from "zod";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";

export interface CreateApiKeyState {
  errors?: { name?: string; scopes?: string; form?: string };
  created?: { id: string; name: string; key: string };
}

const keyInput = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name the key after the tool that uses it.")
    .max(60, "Keep the name to 60 characters."),
  scopes: z
    .array(z.enum(apiKeyScopes))
    .min(1, "Choose at least one kind of access."),
});

export async function createApiKeyAction(
  slug: string,
  _state: CreateApiKeyState,
  formData: FormData,
): Promise<CreateApiKeyState> {
  const store = await requireOwnerStore(slug);
  const { userId } = await auth();
  if (!userId) return { errors: { form: "Sign in again to create a key." } };

  const parsed = keyInput.safeParse({
    name: formData.get("name") ?? "",
    scopes: formData.getAll("scopes"),
  });
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    return {
      errors: { name: fieldErrors.name?.[0], scopes: fieldErrors.scopes?.[0] },
    };
  }

  const result = await createApiKey(await getDb(), store.id, {
    ...parsed.data,
    createdBy: userId,
  });
  if ("error" in result) {
    return {
      errors: {
        form: `A store can have ${maxActiveApiKeys} active keys. Revoke one you no longer use first.`,
      },
    };
  }
  revalidatePath(`/dashboard/${slug}/settings/api-keys`);
  return {
    created: { id: result.id, name: parsed.data.name, key: result.key },
  };
}

export async function revokeApiKeyAction(slug: string, keyId: string) {
  const store = await requireOwnerStore(slug);
  if (!z.uuid().safeParse(keyId).success) {
    return { error: "This key doesn't exist." };
  }
  await revokeApiKey(await getDb(), store.id, keyId);
  revalidatePath(`/dashboard/${slug}/settings/api-keys`);
  return {};
}
