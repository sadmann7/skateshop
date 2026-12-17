"use server";

import { auth, currentUser } from "@clerk/nextjs/server";
import { acceptStoreInvite } from "@skateshop/db/members";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/lib/db";

export interface AcceptInviteState {
  error?: string;
}

const acceptErrors = {
  "not-found": "This invite link doesn't work. Ask for a new one.",
  expired: "This invite has expired. Ask for a new one.",
  used: "This invite was already used or canceled.",
  "email-mismatch":
    "This invite is for another email address. Sign in with that address to accept it.",
  owner: "You already own this store.",
} as const;

export async function acceptInviteAction(
  token: string,
  _state: AcceptInviteState,
): Promise<AcceptInviteState> {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();

  const user = await currentUser();
  const verifiedEmails =
    user?.emailAddresses
      .filter((address) => address.verification?.status === "verified")
      .map((address) => address.emailAddress) ?? [];

  const result = await acceptStoreInvite(await getDb(), token, {
    userId,
    verifiedEmails,
  });
  if (result.error) return { error: acceptErrors[result.error] };

  revalidatePath("/dashboard");
  redirect(`/dashboard/${result.slug}`);
}
