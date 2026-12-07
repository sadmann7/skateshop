import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { resolveStoreRoute, withoutTenantHeaders } from "./store-routing.ts";

const domainRoutes = new Map([["shop.kickflip.test", "kickflip"]]);

function route(host: string, pathname: string) {
  const lookups: string[] = [];
  const result = resolveStoreRoute({
    host,
    pathname,
    rootDomain: "skateshop.dev",
    deploymentHostnames: ["skateshop-git-main.vercel.app"],
    async getStoreSlugForDomain(hostname) {
      lookups.push(hostname);
      return domainRoutes.get(hostname) ?? null;
    },
  });
  return result.then((value) => ({ ...value, lookups }));
}

describe("resolveStoreRoute", () => {
  test("serves a store on its custom domain", async () => {
    assert.deepEqual(await route("shop.kickflip.test", "/"), {
      type: "store",
      pathname: "/s/kickflip--domain/default",
      lookups: ["shop.kickflip.test"],
    });
    assert.deepEqual(await route("Shop.Kickflip.test", "/es/tabla"), {
      type: "store",
      pathname: "/s/kickflip--domain/es/tabla",
      lookups: ["shop.kickflip.test"],
    });
    assert.deepEqual(await route("shop.kickflip.test", "/favicon.ico"), {
      type: "store",
      pathname: "/s/kickflip--domain/default/meta/icon",
      lookups: ["shop.kickflip.test"],
    });
  });

  test("keeps a custom domain to its own store", async () => {
    assert.deepEqual(await route("shop.kickflip.test", "/s/rayo"), {
      type: "store",
      pathname: "/s/kickflip--domain/default/s/rayo",
      lookups: ["shop.kickflip.test"],
    });
    assert.deepEqual(await route("shop.kickflip.test", "/dashboard"), {
      type: "store",
      pathname: "/s/kickflip--domain/default/dashboard",
      lookups: ["shop.kickflip.test"],
    });
  });

  test("answers 404 on a host no store claims", async () => {
    for (const host of ["unknown.example", "evil.example:443"]) {
      assert.deepEqual(await route(host, "/"), {
        type: "not-found",
        lookups: [host.replace(/:\d+$/, "")],
      });
      assert.equal((await route(host, "/sign-in")).type, "not-found");
    }
  });

  test("routes subdomains and the store path without a lookup", async () => {
    assert.deepEqual(await route("kickflip.skateshop.dev", "/classic-deck"), {
      type: "store",
      pathname: "/s/kickflip--sub/default/classic-deck",
      lookups: [],
    });
    assert.deepEqual(await route("kickflip.skateshop.dev", "/images/a.png"), {
      type: "static",
      lookups: [],
    });
    assert.deepEqual(await route("skateshop.dev", "/s/kickflip/es"), {
      type: "store",
      pathname: "/s/kickflip--root/es",
      lookups: [],
    });
    assert.deepEqual(
      await route("skateshop-git-main.vercel.app", "/s/kickflip"),
      { type: "store", pathname: "/s/kickflip--path/default", lookups: [] },
    );
  });

  test("leaves the platform's pages to the platform", async () => {
    for (const host of [
      "skateshop.dev",
      "www.skateshop.dev",
      "skateshop-git-main.vercel.app",
      "localhost:3000",
    ]) {
      assert.deepEqual(await route(host, "/dashboard"), {
        type: "platform",
        lookups: [],
      });
    }
    assert.deepEqual(await route("skateshop.dev", "/favicon.ico"), {
      type: "static",
      lookups: [],
    });
  });
});

describe("withoutTenantHeaders", () => {
  test("drops headers a visitor could use to pick a store", () => {
    const headers = new Headers({
      host: "shop.kickflip.test",
      "x-tenant-id": "rayo",
      "X-Tenant": "rayo",
      "x-store-slug": "rayo",
      "x-skateshop-store": "rayo",
      "x-forwarded-for": "203.0.113.7",
      accept: "text/html",
    });
    const stripped = withoutTenantHeaders(headers);
    assert.ok(stripped);
    assert.deepEqual([...stripped.keys()].sort(), [
      "accept",
      "host",
      "x-forwarded-for",
    ]);
    assert.equal(headers.get("x-tenant-id"), "rayo");
  });

  test("leaves a clean request untouched", () => {
    assert.equal(
      withoutTenantHeaders(new Headers({ "x-storefront": "1", accept: "*/*" })),
      null,
    );
  });
});
