"use server";

import { currentUser } from "@clerk/nextjs/server";
import {
  changeStoreMemberRole,
  createStoreInvite,
  removeStoreMember,
  revokeStoreInvite,
  transferStoreOwnership,
} from "@skateshop/db/members";
import { canStoreRole, invitableStoreRoles } from "@skateshop/db/store-roles";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import * as z from "zod";

import { getDb } from "@/lib/db";
import { requireStoreAccess, requireStoreMember } from "@/lib/store-access";
import { getStoreInvitePath, sendStoreInviteEmail } from "@/lib/store-invites";

export interface InviteMemberState {
  errors?: { email?: string; role?: string; form?: string };
  invited?: { email: string; url: string; isEmailSent: boolean; at: number };
}

export interface TeamActionResult {
  error?: string;
}

const inviteForm = z.object({
  email: z
    .email("Enter an email address, such as sam@example.com.")
    .max(254, "Enter an email address, such as sam@example.com."),
  role: z.enum(invitableStoreRoles, "Choose a role."),
});

function getText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

async function getRequestOrigin() {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") ?? "localhost:3000";
  const protocol =
    requestHeaders.get("x-forwarded-proto") ??
    (host.startsWith("localhost") ? "http" : "https");
  return `${protocol}://${host}`;
}

function getUserDisplayName(user: Awaited<ReturnType<typeof currentUser>>) {
  return user?.fullName || user?.primaryEmailAddress?.emailAddress || null;
}

export async function inviteMemberAction(
  slug: string,
  _state: InviteMemberState,
  formData: FormData,
): Promise<InviteMemberState> {
  const store = await requireStoreAccess(slug, "team");
  const parsed = inviteForm.safeParse({
    email: getText(formData, "email").trim(),
    role: formData.get("role"),
  });
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    return {
      errors: { email: fieldErrors.email?.[0], role: fieldErrors.role?.[0] },
    };
  }

  const db = await getDb();
  const result = await createStoreInvite(db, store.id, {
    email: parsed.data.email,
    role: parsed.data.role,
    invitedBy: store.userId,
  });
  if (result.error === "member") {
    return { errors: { email: "This person is already on the team." } };
  }
  if (result.error === "team-full") {
    return {
      errors: {
        form: "This team is full. Remove someone or cancel an invite first.",
      },
    };
  }
  if (result.error) notFound();

  const url = new URL(
    getStoreInvitePath(result.token),
    await getRequestOrigin(),
  ).href;
  let isEmailSent = true;
  try {
    await sendStoreInviteEmail({
      id: result.inviteId,
      email: parsed.data.email.toLowerCase(),
      storeName: store.name,
      inviterName: getUserDisplayName(await currentUser()),
      role: parsed.data.role,
      url,
      expiresAt: result.expiresAt,
    });
  } catch (error) {
    console.error("Could not send the store invite email", error);
    isEmailSent = false;
  }

  revalidatePath(`/dashboard/${slug}/settings/team`);
  return {
    invited: {
      email: parsed.data.email.toLowerCase(),
      url,
      isEmailSent,
      at: Date.now(),
    },
  };
}

export async function revokeInviteAction(
  slug: string,
  inviteId: string,
): Promise<TeamActionResult> {
  const store = await requireStoreAccess(slug, "team");
  if (!z.uuid().safeParse(inviteId).success) {
    return { error: "This invite doesn't exist." };
  }
  const isRevoked = await revokeStoreInvite(await getDb(), store.id, inviteId);
  revalidatePath(`/dashboard/${slug}/settings/team`);
  return isRevoked
    ? {}
    : { error: "This invite was already used or canceled." };
}

export async function changeMemberRoleAction(
  slug: string,
  userId: string,
  role: string,
): Promise<TeamActionResult> {
  const store = await requireStoreAccess(slug, "team");
  const parsedRole = z.enum(invitableStoreRoles).safeParse(role);
  if (!parsedRole.success) return { error: "Choose a role." };
  if (userId === store.userId) {
    return { error: "Ask another admin or the owner to change your role." };
  }

  const isChanged = await changeStoreMemberRole(
    await getDb(),
    store.id,
    userId,
    parsedRole.data,
  );
  revalidatePath(`/dashboard/${slug}`, "layout");
  return isChanged ? {} : { error: "This person isn't on the team anymore." };
}

export async function removeMemberAction(
  slug: string,
  userId: string,
): Promise<TeamActionResult> {
  const store = await requireStoreMember(slug);
  const isLeaving = store.userId === userId;
  if (isLeaving && store.role === "owner") {
    return { error: "Transfer ownership before you leave this store." };
  }
  if (!isLeaving && !canStoreRole(store.role, "team")) notFound();

  const isRemoved = await removeStoreMember(await getDb(), store.id, userId);
  if (isLeaving) {
    revalidatePath("/dashboard");
    redirect("/dashboard");
  }
  revalidatePath(`/dashboard/${slug}`, "layout");
  return isRemoved ? {} : { error: "This person isn't on the team anymore." };
}

export async function transferOwnershipAction(
  slug: string,
  userId: string,
): Promise<TeamActionResult> {
  const store = await requireStoreAccess(slug, "transfer");
  const result = await transferStoreOwnership(await getDb(), store.id, {
    fromUserId: store.userId,
    toUserId: userId,
  });
  if (result.error === "not-member") {
    return { error: "Only someone on the team can become the owner." };
  }
  if (result.error === "store-limit") {
    return {
      error: "They already own as many stores as an account can.",
    };
  }
  if (result.error) {
    return { error: "Only the owner can transfer this store." };
  }
  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/${slug}`, "layout");
  return {};
}
