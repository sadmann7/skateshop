import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { fillFromSession, getTeamPersonLabel } from "./team-person.ts";

const unsynced = { name: null, email: null, isDeleted: false };
const sessionUser = {
  fullName: "Olive Tester",
  primaryEmailAddress: { emailAddress: "olive@example.com" },
};

describe("getTeamPersonLabel", () => {
  test("calls only deleted accounts former members", () => {
    assert.equal(
      getTeamPersonLabel({ ...unsynced, isDeleted: true }),
      "Former member",
    );
    assert.equal(getTeamPersonLabel(unsynced), "Team member");
  });

  test("prefers the name, then the email", () => {
    const person = { ...unsynced, email: "ada@example.com" };
    assert.equal(getTeamPersonLabel({ ...person, name: "Ada" }), "Ada");
    assert.equal(getTeamPersonLabel(person), "ada@example.com");
  });
});

describe("fillFromSession", () => {
  test("uses the session's name and email when the database has neither", () => {
    assert.deepEqual(fillFromSession(unsynced, sessionUser), {
      name: "Olive Tester",
      email: "olive@example.com",
      isDeleted: false,
    });
  });

  test("labels someone without a name by their email", () => {
    const person = fillFromSession(unsynced, {
      ...sessionUser,
      fullName: null,
    });
    assert.equal(getTeamPersonLabel(person), "olive@example.com");
  });

  test("keeps saved details, deleted accounts and people without a session", () => {
    const saved = { ...unsynced, name: "Ada", email: "ada@example.com" };
    assert.equal(fillFromSession(saved, sessionUser), saved);
    const deleted = { ...unsynced, isDeleted: true };
    assert.equal(fillFromSession(deleted, sessionUser), deleted);
    assert.deepEqual(fillFromSession(unsynced, null), unsynced);
  });
});
