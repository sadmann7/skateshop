import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { resolveStoreRoute, withoutTenantHeaders } from "./store-routing.ts";

const domainRoutes = new Map([["shop.kickflip.test", "kickflip"]]);

function route(
  host: string,
  pathname: string,
  options: { search?: string; isStorePathRedirected?: boolean } = {},
) {
  const lookups: string[] = [];
  const result = resolveStoreRoute({
    host,
    pathname,
    ...options,
    rootDomain: host.includes("localhost") ? "localhost" : "skateshop.dev",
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
    assert.deepEqual(await route("preview.example", "/s/kickflip"), {
      type: "not-found",
      lookups: ["preview.example"],
    });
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

describe("resolveStoreRoute with store path redirects", () => {
  const redirected = { isStorePathRedirected: true };

  test("sends an old store path to the same page on the subdomain", async () => {
    assert.deepEqual(
      await route("skateshop.dev", "/s/kickflip/es/classic-deck", {
        ...redirected,
        search: "?variant=8&utm_source=email",
      }),
      {
        type: "redirect",
        url: "https://kickflip.skateshop.dev/es/classic-deck?variant=8&utm_source=email",
        lookups: [],
      },
    );
    assert.deepEqual(
      await route("www.skateshop.dev", "/s/kickflip", redirected),
      {
        type: "redirect",
        url: "https://kickflip.skateshop.dev/",
        lookups: [],
      },
    );
    assert.deepEqual(
      await route("localhost:3000", "/s/kickflip/cart", redirected),
      {
        type: "redirect",
        url: "http://kickflip.localhost:3000/cart",
        lookups: [],
      },
    );
  });

  test("keeps the store path on the platform while the flag is off", async () => {
    assert.deepEqual(await route("skateshop.dev", "/s/kickflip/cart"), {
      type: "store",
      pathname: "/s/kickflip--root/default/cart",
      lookups: [],
    });
  });

  test("never redirects to a reserved or malformed subdomain", async () => {
    for (const slug of [
      "www",
      "app",
      "admin",
      "api",
      "mail",
      "Kickflip",
      "kick--sub",
      "a.b",
    ]) {
      assert.notEqual(
        (await route("skateshop.dev", `/s/${slug}/x`, redirected)).type,
        "redirect",
        slug,
      );
    }
  });

  test("leaves subdomains and custom domains as they are", async () => {
    assert.deepEqual(
      await route("kickflip.skateshop.dev", "/s/rayo", redirected),
      {
        type: "store",
        pathname: "/s/kickflip--sub/default/s/rayo",
        lookups: [],
      },
    );
    assert.deepEqual(await route("shop.kickflip.test", "/s/rayo", redirected), {
      type: "store",
      pathname: "/s/kickflip--domain/default/s/rayo",
      lookups: ["shop.kickflip.test"],
    });
  });
});

describe("resolveStoreRoute on previews", () => {
  const branchHost =
    "skateshop-git-sadman-base-580-store-subdomains-sadmann7s-projects.vercel.app";

  function previewRoute(host: string, pathname: string, search = "") {
    return resolveStoreRoute({
      host,
      pathname,
      search,
      rootDomain: "skateshop.dev",
      deploymentHostnames: [
        "skateshop-a1b2c3d4e-sadmann7s-projects.vercel.app",
        branchHost,
      ],
      async getStoreSlugForDomain() {
        throw new Error("Previews never look up a custom domain.");
      },
    });
  }

  test("serves the store named before `---` from the deployment", async () => {
    assert.deepEqual(
      await previewRoute(
        "kickflip---skateshop-a1b2c3d4e-sadmann7s-projects.vercel.app",
        "/es/classic-deck",
      ),
      { type: "store", pathname: "/s/kickflip--preview/es/classic-deck" },
    );
    assert.deepEqual(
      await previewRoute(
        "kickflip---skateshop-a1b2c3d4e-sadmann7s-projects.vercel.app",
        "/favicon.ico",
      ),
      { type: "store", pathname: "/s/kickflip--preview/default/meta/icon" },
    );
  });

  test("redirects the store path to the store's preview host, without the flag", async () => {
    assert.deepEqual(
      await previewRoute(
        "skateshop-a1b2c3d4e-sadmann7s-projects.vercel.app",
        "/s/kickflip/cart",
        "?checkout=canceled",
      ),
      {
        type: "redirect",
        url: "https://kickflip---skateshop-a1b2c3d4e-sadmann7s-projects.vercel.app/cart?checkout=canceled",
      },
    );
    assert.deepEqual(await previewRoute(branchHost, "/s/kickflip"), {
      type: "redirect",
      url: "https://kickflip---skateshop-a1b2c3d4e-sadmann7s-projects.vercel.app/",
    });
  });

  test("keeps the store path when no preview host leaves room for the slug", async () => {
    const slug = "a".repeat(40);
    assert.deepEqual(await previewRoute(branchHost, `/s/${slug}`), {
      type: "store",
      pathname: `/s/${slug}--path/default`,
    });
  });

  test("leaves the platform's pages on a preview to the platform", async () => {
    assert.deepEqual(await previewRoute(branchHost, "/dashboard"), {
      type: "platform",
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
