import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  deleteOwnerAccount,
  formatSessionDevice,
  formatSessionLocation,
  maxAccountNameLength,
  maxProfileImageBytes,
  parseAccountName,
  sortActiveSessions,
  validateProfileImage,
} from "./account-profile.ts";

describe("parseAccountName", () => {
  test("trims valid names", () => {
    assert.deepEqual(
      parseAccountName({ firstName: "  Ada ", lastName: " Lovelace  " }),
      { ok: true, firstName: "Ada", lastName: "Lovelace" },
    );
  });

  test("rejects names longer than the limit", () => {
    const tooLong = "a".repeat(maxAccountNameLength + 1);
    const first = parseAccountName({ firstName: tooLong, lastName: "" });
    assert.equal(first.ok, false);
    if (!first.ok) assert.equal(first.field, "firstName");

    const last = parseAccountName({ firstName: "Ada", lastName: tooLong });
    assert.equal(last.ok, false);
    if (!last.ok) assert.equal(last.field, "lastName");
  });
});

describe("validateProfileImage", () => {
  test("accepts supported formats under the size limit", () => {
    assert.equal(validateProfileImage({ type: "image/png", size: 1024 }), null);
    assert.equal(
      validateProfileImage({ type: "image/webp", size: maxProfileImageBytes }),
      null,
    );
  });

  test("rejects unsupported formats and oversized files", () => {
    assert.ok(validateProfileImage({ type: "image/svg+xml", size: 1024 }));
    assert.ok(
      validateProfileImage({
        type: "image/jpeg",
        size: maxProfileImageBytes + 1,
      }),
    );
  });
});

describe("sortActiveSessions", () => {
  test("keeps active sessions with the current device first, then newest", () => {
    const sessions = [
      { id: "s1", status: "active", lastActiveAt: "2026-12-07T10:00:00Z" },
      { id: "s2", status: "ended", lastActiveAt: "2026-12-08T12:00:00Z" },
      { id: "s3", status: "active", lastActiveAt: "2026-12-08T11:00:00Z" },
      { id: "s4", status: "active", lastActiveAt: "2026-12-06T09:00:00Z" },
    ];
    assert.deepEqual(
      sortActiveSessions(sessions, "s4").map((session) => session.id),
      ["s4", "s3", "s1"],
    );
  });
});

describe("session formatting", () => {
  test("formats device and location parts cleanly", () => {
    assert.equal(
      formatSessionDevice({
        deviceType: "macOS",
        browserName: "Chrome",
        browserVersion: "145",
      }),
      "macOS · Chrome 145",
    );
    assert.equal(formatSessionDevice({}), "Unknown device");
    assert.equal(
      formatSessionLocation({
        city: "Mumbai",
        country: "India",
        ipAddress: "203.0.113.10",
      }),
      "Mumbai, India · 203.0.113.10",
    );
    assert.equal(formatSessionLocation({}), "");
  });
});

describe("deleteOwnerAccount", () => {
  test("rejects unauthenticated callers without deleting", async () => {
    let deleted: string | null = null;
    const result = await deleteOwnerAccount({
      userId: null,
      hasReverification: true,
      countActiveStores: async () => 0,
      deleteUser: async (id) => {
        deleted = id;
      },
      makeReverificationError: () => ({ clerk_error: "reverification" }),
    });
    assert.deepEqual(result, {
      ok: false,
      error: "Sign in to delete your account.",
    });
    assert.equal(deleted, null);
  });

  test("blocks deletion while the owner still has active stores", async () => {
    let deleted: string | null = null;
    const result = await deleteOwnerAccount({
      userId: "user_123",
      hasReverification: true,
      countActiveStores: async () => 2,
      deleteUser: async (id) => {
        deleted = id;
      },
      makeReverificationError: () => ({ clerk_error: "reverification" }),
    });
    assert.deepEqual(result, {
      ok: false,
      error: "Archive your active stores before deleting your account.",
    });
    assert.equal(deleted, null);
  });

  test("requires strict reverification before deleting in Clerk", async () => {
    let deleted: string | null = null;
    const reverificationPayload = { clerk_error: { type: "reverification" } };
    const result = await deleteOwnerAccount({
      userId: "user_123",
      hasReverification: false,
      countActiveStores: async () => 0,
      deleteUser: async (id) => {
        deleted = id;
      },
      makeReverificationError: () => reverificationPayload,
    });
    assert.equal(result, reverificationPayload);
    assert.equal(deleted, null);
  });

  test("delegates deletion to Clerk once stores are archived and reverified", async () => {
    let deleted: string | null = null;
    const result = await deleteOwnerAccount({
      userId: "user_123",
      hasReverification: true,
      countActiveStores: async () => 0,
      deleteUser: async (id) => {
        deleted = id;
      },
      makeReverificationError: () => ({ clerk_error: "reverification" }),
    });
    assert.deepEqual(result, { ok: true });
    assert.equal(deleted, "user_123");
  });
});
