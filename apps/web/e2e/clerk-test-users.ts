import { type ClerkClient, createClerkClient, type User } from "@clerk/backend";

const testEmailTag = "+clerk_test";
const testEmailSuffix = `${testEmailTag}@example.com`;
const runEmailPrefix = "skateshop-e2e-run-";
const pageSize = 100;

export const sharedOwnerEmails = new Set([
  "skateshop-e2e+clerk_test@example.com",
  "skateshop-auth-e2e+clerk_test@example.com",
  "skateshop-account-e2e+clerk_test@example.com",
]);

export function createDevClerk(): ClerkClient {
  const secretKey = process.env.CLERK_SECRET_KEY ?? "";
  if (!secretKey.startsWith("sk_test_")) {
    throw new Error(
      "CLERK_SECRET_KEY must be a development key (sk_test_). Test users are never deleted from production.",
    );
  }
  return createClerkClient({ secretKey });
}

export function getRunId() {
  const runId = process.env.E2E_RUN_ID;
  if (!runId) throw new Error("E2E_RUN_ID is set by the e2e global setup.");
  return runId;
}

export function getRunUserEmail(name: string) {
  return `${runEmailPrefix}${getRunId()}-${name}${testEmailSuffix}`;
}

function getEmails(user: User) {
  return user.emailAddresses.map((address) =>
    address.emailAddress.toLowerCase(),
  );
}

export function isDisposableTestUser(user: User) {
  const emails = getEmails(user);
  return (
    emails.length > 0 &&
    emails.every((email) => email.endsWith(testEmailSuffix)) &&
    !emails.some((email) => sharedOwnerEmails.has(email))
  );
}

async function listUsers(
  clerk: ClerkClient,
  params: { query: string; createdAtBefore?: number },
) {
  const users: User[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data } = await clerk.users.getUserList({
      ...params,
      limit: pageSize,
      offset,
      orderBy: "+created_at",
    });
    users.push(...data);
    if (data.length < pageSize) return users;
  }
}

export async function listStaleTestUsers(
  clerk: ClerkClient,
  olderThanMs: number,
) {
  const users = await listUsers(clerk, {
    query: testEmailTag,
    createdAtBefore: Date.now() - olderThanMs,
  });
  return users.filter(isDisposableTestUser);
}

export async function deleteRunUsers(clerk: ClerkClient, runId: string) {
  const prefix = `${runEmailPrefix}${runId}-`;
  const users = await listUsers(clerk, { query: prefix });
  const runUsers = users.filter(
    (user) =>
      isDisposableTestUser(user) &&
      getEmails(user).every((email) => email.startsWith(prefix)),
  );
  for (const user of runUsers) await clerk.users.deleteUser(user.id);
  return runUsers.length;
}

export async function deleteUserByEmail(clerk: ClerkClient, email: string) {
  const { data } = await clerk.users.getUserList({ emailAddress: [email] });
  const users = data.filter(isDisposableTestUser);
  for (const user of users) await clerk.users.deleteUser(user.id);
  return users.length;
}
