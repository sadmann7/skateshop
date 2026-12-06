import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getSignUpRedirect } from "./sign-up.ts";

describe("getSignUpRedirect", () => {
  test("sends /sign-up to the create step of the combined flow", () => {
    assert.equal(getSignUpRedirect([], {}), "/sign-in/create");
  });

  test("keeps the step and a local redirect_url", () => {
    assert.equal(
      getSignUpRedirect(["verify-email-address"], {
        redirect_url: "/dashboard/new",
      }),
      "/sign-in/create/verify-email-address?redirect_url=%2Fdashboard%2Fnew",
    );
  });

  test("keeps Clerk's other parameters, such as an invitation ticket", () => {
    assert.equal(
      getSignUpRedirect([], { __clerk_ticket: "abc", tags: ["a", "b"] }),
      "/sign-in/create?__clerk_ticket=abc&tags=a&tags=b",
    );
  });

  test("drops a redirect_url that leaves the site", () => {
    assert.equal(
      getSignUpRedirect([], { redirect_url: "//evil.example/x" }),
      "/sign-in/create",
    );
    assert.equal(
      getSignUpRedirect([], {
        redirect_url: "https://evil.example",
        __clerk_ticket: "abc",
      }),
      "/sign-in/create?__clerk_ticket=abc",
    );
  });

  test("drops a redirect_url that browsers would resolve off-site", () => {
    for (const redirectUrl of ["/\\evil.example", "/\t/evil.example"]) {
      assert.equal(
        getSignUpRedirect([], { redirect_url: redirectUrl }),
        "/sign-in/create",
      );
    }
    assert.equal(
      getSignUpRedirect([], {
        redirect_url: ["/dashboard", "https://evil.example"],
      }),
      "/sign-in/create?redirect_url=%2Fdashboard",
    );
  });
});
