import { createClerkClient } from "@clerk/backend";
import { createDb, getDatabaseUrl } from "@skateshop/db";
import { upsertClerkUser } from "@skateshop/db/users";

const pageSize = 100;

const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
const db = createDb(getDatabaseUrl());

let synced = 0;
try {
  for (let offset = 0; ; offset += pageSize) {
    const { data } = await clerk.users.getUserList({
      limit: pageSize,
      offset,
      orderBy: "created_at",
    });
    for (const user of data) {
      if (!user.raw) continue;
      await upsertClerkUser(db, user.raw);
      synced += 1;
    }
    if (data.length < pageSize) break;
  }
} finally {
  await db.$client.end();
}

console.log(`Synced ${synced} users from Clerk.`);
