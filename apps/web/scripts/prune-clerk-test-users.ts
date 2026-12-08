import { parseArgs } from "node:util";

import {
  createDevClerk,
  listStaleTestUsers,
  sharedOwnerEmails,
} from "../e2e/clerk-test-users.ts";

const dayMs = 24 * 60 * 60 * 1000;

const { values } = parseArgs({
  options: { "dry-run": { type: "boolean", default: false } },
});
const isDryRun = values["dry-run"];

const clerk = createDevClerk();
const { totalCount: before } = await clerk.users.getUserList({ limit: 1 });
const staleUsers = await listStaleTestUsers(clerk, dayMs);

console.log(`Clerk development instance: ${before} users.`);
console.log(
  `${staleUsers.length} +clerk_test users are older than a day, not counting ${[...sharedOwnerEmails].join(" and ")}.`,
);
for (const user of staleUsers) {
  const emails = user.emailAddresses.map((address) => address.emailAddress);
  console.log(
    `  ${new Date(user.createdAt).toISOString()}  ${user.id}  ${emails.join(", ")}`,
  );
}

if (isDryRun) {
  console.log("Dry run: nothing deleted.");
} else {
  for (const user of staleUsers) await clerk.users.deleteUser(user.id);
  const { totalCount: after } = await clerk.users.getUserList({ limit: 1 });
  console.log(`Deleted ${staleUsers.length}. ${after} users remain.`);
}
