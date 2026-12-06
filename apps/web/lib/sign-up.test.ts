import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getSignUpRedirect } from "./sign-up.ts";

describe("getSignUpRedirect", () => {
  test("sends /sign-up to the create step of the combined flow", () => {
    assert.equal(getSignUpRedirect([], undefined), "/sign-in/create");
  });

  test("keeps the step and a local redirect_url", () => {
    assert.equal(
      getSignUpRedirect(["verify-email-address"], "/dashboard/new"),
      "/sign-in/create/verify-email-address?redirect_url=%2Fdashboard%2Fnew",
    );
  });

  test("drops a redirect_url that leaves the site", () => {
    assert.equal(getSignUpRedirect([], "//evil.example/x"), "/sign-in/create");
    assert.equal(
      getSignUpRedirect([], "https://evil.example"),
      "/sign-in/create",
    );
  });
});
