import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { handleClerkWebhookEvent } from "./clerk-webhook.ts";

describe("handleClerkWebhookEvent", () => {
  test("routes user.deleted through deleteUser without dropping the row", async () => {
    const calls: string[] = [];
    await handleClerkWebhookEvent(
      { type: "user.deleted", data: { id: "user_gone" } },
      {
        upsertUser: async () => {
          calls.push("upsert");
        },
        deleteUser: async (id) => {
          calls.push(`delete:${id}`);
        },
        mergeUsers: async () => {
          calls.push("merge");
        },
      },
    );
    assert.deepEqual(calls, ["delete:user_gone"]);
  });

  test("ignores user.deleted when no user id is present", async () => {
    const calls: string[] = [];
    await handleClerkWebhookEvent(
      { type: "user.deleted", data: {} },
      {
        upsertUser: async () => {
          calls.push("upsert");
        },
        deleteUser: async (id) => {
          calls.push(`delete:${id}`);
        },
        mergeUsers: async () => {
          calls.push("merge");
        },
      },
    );
    assert.deepEqual(calls, []);
  });
});
