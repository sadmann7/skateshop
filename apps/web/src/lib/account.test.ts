import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  getAccountInitials,
  getAccountSummary,
  hasDistinctAccountEmail,
} from "./account.ts";

describe("getAccountInitials", () => {
  test("takes first and last initials from a full name", () => {
    assert.equal(getAccountInitials("Ada Lovelace", "ada@example.com"), "AL");
    assert.equal(
      getAccountInitials("  Mary Jane Watson  ", "mj@example.com"),
      "MW",
    );
  });

  test("falls back to two letters from a single name or email", () => {
    assert.equal(getAccountInitials("Cher", "cher@example.com"), "CH");
    assert.equal(getAccountInitials("", "owner@example.com"), "OW");
    assert.equal(getAccountInitials("", ""), "A");
  });

  test("handles non-ASCII characters without splitting code points", () => {
    assert.equal(getAccountInitials("Élodie Álvarez", ""), "ÉÁ");
  });
});

describe("getAccountSummary", () => {
  test("keeps uploaded images and hides default Clerk avatars", () => {
    const withPhoto = getAccountSummary({
      firstName: "Ada",
      lastName: "Lovelace",
      primaryEmailAddress: { emailAddress: "ada@example.com" },
      hasImage: true,
      imageUrl: "https://img.clerk.com/ada",
    });
    assert.deepEqual(withPhoto, {
      name: "Ada Lovelace",
      email: "ada@example.com",
      initials: "AL",
      imageUrl: "https://img.clerk.com/ada",
    });

    const withoutPhoto = getAccountSummary({
      firstName: "Ada",
      lastName: "Lovelace",
      primaryEmailAddress: { emailAddress: "ada@example.com" },
      hasImage: false,
      imageUrl: "https://img.clerk.com/default",
    });
    assert.equal(withoutPhoto.imageUrl, null);
  });

  test("falls back to email when no name is set", () => {
    const summary = getAccountSummary({
      primaryEmailAddress: { emailAddress: "owner@example.com" },
    });
    assert.equal(summary.name, "owner@example.com");
    assert.equal(summary.email, "owner@example.com");
    assert.equal(summary.initials, "OW");
    assert.equal(hasDistinctAccountEmail(summary), false);
  });

  test("handles a missing user", () => {
    assert.deepEqual(getAccountSummary(null), {
      name: "Account",
      email: "",
      initials: "AC",
      imageUrl: null,
    });
  });
});
