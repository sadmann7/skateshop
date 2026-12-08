import { createDevClerk, deleteRunUsers, getRunId } from "./clerk-test-users";

export default async function globalTeardown() {
  const deleted = await deleteRunUsers(createDevClerk(), getRunId());
  if (deleted > 0) console.log(`Deleted ${deleted} Clerk users this run made.`);
}
