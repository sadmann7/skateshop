"use server";

import { auth, clerkClient, reverificationError } from "@clerk/nextjs/server";
import { countOwnerStores } from "@skateshop/db/dashboard";

import { deleteOwnerAccount, parseAccountName } from "@/lib/account-profile";
import { getDb } from "@/lib/db";

export type UpdateAccountNameResult =
  | { ok: true; firstName: string; lastName: string }
  | { ok: false; field?: "firstName" | "lastName"; error: string };

export async function updateAccountNameAction(input: {
  firstName: string;
  lastName: string;
}): Promise<UpdateAccountNameResult> {
  const { userId } = await auth();
  if (!userId) {
    return { ok: false, error: "Sign in to update your profile." };
  }

  const parsed = parseAccountName(input);
  if (!parsed.ok) return parsed;

  try {
    const clerk = await clerkClient();
    await clerk.users.updateUser(userId, {
      firstName: parsed.firstName,
      lastName: parsed.lastName,
    });
    return {
      ok: true,
      firstName: parsed.firstName,
      lastName: parsed.lastName,
    };
  } catch {
    return {
      ok: false,
      error: "We couldn't update your profile. Try again.",
    };
  }
}

export async function deleteAccountAction() {
  const { userId, has } = await auth();
  return deleteOwnerAccount({
    userId,
    hasReverification: Boolean(userId && has({ reverification: "strict" })),
    countActiveStores: async (id) => countOwnerStores(await getDb(), id),
    deleteUser: async (id) => {
      const clerk = await clerkClient();
      await clerk.users.deleteUser(id);
    },
    makeReverificationError: () => reverificationError("strict"),
  });
}
