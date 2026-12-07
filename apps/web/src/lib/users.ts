import { currentUser } from "@clerk/nextjs/server";
import { getUserEmail, upsertClerkUser } from "@skateshop/db/users";

import { getDb } from "@/lib/db";

export async function getSignedInUserEmail(userId: string) {
  const db = await getDb();
  const email = await getUserEmail(db, userId);
  if (email) return email;

  const user = await currentUser();
  if (!user?.raw || user.id !== userId) return null;
  await upsertClerkUser(db, user.raw);
  return user.primaryEmailAddress?.emailAddress ?? null;
}
