import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getRedirectPath, withSearchParams } from "./auth-redirect.ts";

const origin = "https://skateshop.example";

describe("getRedirectPath", () => {
  test("uses the fallback without a redirect", () => {
    assert.equal(getRedirectPath(null, origin, "/dashboard"), "/dashboard");
    assert.equal(getRedirectPath("", origin, "/dashboard"), "/dashboard");
  });

  test("keeps a local path with its query and hash", () => {
    assert.equal(
      getRedirectPath(
        "/dashboard/kickflip/orders?status=paid#top",
        origin,
        "/dashboard",
      ),
      "/dashboard/kickflip/orders?status=paid#top",
    );
  });

  test("keeps an absolute URL on the same origin, as redirectToSignIn sends", () => {
    assert.equal(
      getRedirectPath(`${origin}/dashboard/new`, origin, "/dashboard"),
      "/dashboard/new",
    );
  });

  test("drops a redirect that leaves the site", () => {
    for (const value of [
      "https://evil.example/dashboard",
      "//evil.example/x",
      "/\\evil.example",
      "/\t/evil.example",
      "javascript:alert(1)",
      "/.//evil.example/",
      `${origin}//evil.example`,
    ]) {
      assert.equal(getRedirectPath(value, origin, "/dashboard"), "/dashboard");
    }
  });

  test("drops a redirect back to the sign-in or sign-up pages", () => {
    for (const value of [
      "/sign-in",
      "/sign-up/verify",
      `${origin}/sign-in/sso-callback`,
    ]) {
      assert.equal(
        getRedirectPath(value, origin, "/dashboard/new"),
        "/dashboard/new",
      );
    }
    assert.equal(
      getRedirectPath("/sign-ins", origin, "/dashboard"),
      "/sign-ins",
    );
  });
});

describe("withSearchParams", () => {
  test("returns the path alone without parameters", () => {
    assert.equal(withSearchParams("/sign-up", {}), "/sign-up");
  });

  test("keeps every value, such as an invitation ticket and a redirect", () => {
    assert.equal(
      withSearchParams("/sign-up", {
        __clerk_ticket: "abc",
        redirect_url: "/dashboard/new",
        tags: ["a", "b"],
        empty: undefined,
      }),
      "/sign-up?__clerk_ticket=abc&redirect_url=%2Fdashboard%2Fnew&tags=a&tags=b",
    );
  });
});
