import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  decodeSegment,
  getStorefrontPath,
  getStoreOrigin,
  getStorePathFromPathname,
  getStoreSegment,
  getStoreSlugFromHost,
  getStoreUrl,
  parseStoreSegment,
} from "./tenancy.ts";

describe("getStoreSlugFromHost", () => {
  test("reads the store from a subdomain", () => {
    assert.equal(
      getStoreSlugFromHost("kickflip.skateshop.dev", "skateshop.dev"),
      "kickflip",
    );
    assert.equal(
      getStoreSlugFromHost("kickflip.localhost:3000", "localhost"),
      "kickflip",
    );
    assert.equal(
      getStoreSlugFromHost("KickFlip.Skateshop.dev", "skateshop.dev"),
      "kickflip",
    );
  });

  test("treats the root domain, www and other hosts as the platform", () => {
    for (const host of [
      "skateshop.dev",
      "www.skateshop.dev",
      "skateshop-git-main.vercel.app",
      "notskateshop.dev",
      "",
      "bad host",
    ]) {
      assert.equal(getStoreSlugFromHost(host, "skateshop.dev"), null, host);
    }
    assert.equal(getStoreSlugFromHost("localhost:3000", "localhost"), null);
  });

  test("keeps nested subdomains whole so they match no store", () => {
    assert.equal(
      getStoreSlugFromHost("a.kickflip.skateshop.dev", "skateshop.dev"),
      "a.kickflip",
    );
  });
});

describe("getStorePathFromPathname", () => {
  test("reads the store from the path fallback", () => {
    assert.deepEqual(getStorePathFromPathname("/s/kickflip"), {
      slug: "kickflip",
      pathname: "/",
    });
    assert.deepEqual(getStorePathFromPathname("/s/kickflip/es/lija"), {
      slug: "kickflip",
      pathname: "/es/lija",
    });
  });

  test("ignores other paths", () => {
    for (const pathname of ["/", "/s", "/s/", "/sign-in", "/shop/kickflip"]) {
      assert.equal(getStorePathFromPathname(pathname), null, pathname);
    }
  });
});

describe("getStorefrontPath", () => {
  test("keeps a locale prefix", () => {
    assert.equal(getStorefrontPath("kickflip", "/es"), "/s/kickflip/es");
    assert.equal(
      getStorefrontPath("kickflip", "/es/tabla-clasica"),
      "/s/kickflip/es/tabla-clasica",
    );
  });

  test("marks paths without a locale for the store's default locale", () => {
    assert.equal(getStorefrontPath("kickflip", "/"), "/s/kickflip/default");
    assert.equal(
      getStorefrontPath("kickflip", "/classic-deck"),
      "/s/kickflip/default/classic-deck",
    );
    assert.equal(
      getStorefrontPath("rayo", "/%D9%84%D9%88%D8%AD"),
      "/s/rayo/default/%D9%84%D9%88%D8%AD",
    );
  });

  test("never lets a path pick the default locale marker itself", () => {
    assert.equal(
      getStorefrontPath("kickflip", "/default"),
      "/s/kickflip/default/default",
    );
  });
});

describe("decodeSegment", () => {
  test("gives the same slug for encoded and decoded params", () => {
    assert.equal(decodeSegment("%D9%84%D9%88%D8%AD"), "لوح");
    assert.equal(decodeSegment("لوح"), "لوح");
    assert.equal(decodeSegment("tabla-clasica"), "tabla-clasica");
  });

  test("leaves a malformed segment as it is", () => {
    assert.equal(decodeSegment("%E0%A4%A"), "%E0%A4%A");
  });
});

function origin(host: string, slug = "kickflip") {
  return getStoreOrigin(host, slug, "skateshop.dev", [
    "skateshop-git-main.vercel.app",
  ]);
}

describe("getStoreOrigin", () => {
  test("returns the origin of a host that serves the store", () => {
    assert.equal(
      origin("kickflip.skateshop.dev"),
      "https://kickflip.skateshop.dev",
    );
    assert.equal(origin("skateshop.dev"), "https://skateshop.dev");
    assert.equal(origin("www.skateshop.dev"), "https://www.skateshop.dev");
    assert.equal(
      origin("skateshop-git-main.vercel.app"),
      "https://skateshop-git-main.vercel.app",
    );
    assert.equal(
      getStoreOrigin("localhost:3402", "kickflip", "localhost", []),
      "http://localhost:3402",
    );
  });

  test("refuses hosts the app doesn't serve, and other stores' hosts", () => {
    assert.equal(origin("evil.example"), null);
    assert.equal(origin("skateshop.dev.evil.example"), null);
    assert.equal(origin("rayo.skateshop.dev"), null);
    assert.equal(origin("evil.example@skateshop.dev"), null);
    assert.equal(origin("skateshop.dev/evil"), null);
    assert.equal(origin(""), null);
  });
});

describe("getStoreUrl", () => {
  test("links to the store's subdomain from the platform domain", () => {
    assert.equal(
      getStoreUrl("kickflip", "skateshop.dev", "skateshop.dev"),
      "https://kickflip.skateshop.dev",
    );
    assert.equal(
      getStoreUrl("kickflip", "www.skateshop.dev", "skateshop.dev"),
      "https://kickflip.skateshop.dev",
    );
    assert.equal(
      getStoreUrl("kickflip", "localhost:3000", "localhost"),
      "http://kickflip.localhost:3000",
    );
  });

  test("falls back to the store path on any other host", () => {
    assert.equal(
      getStoreUrl("kickflip", "skateshop-git-main.vercel.app", "skateshop.dev"),
      "/s/kickflip",
    );
    assert.equal(getStoreUrl("kickflip", "", "skateshop.dev"), "/s/kickflip");
  });
});

describe("getStoreSegment", () => {
  test("marks a request on the store's own subdomain", () => {
    assert.equal(
      getStoreSegment("kickflip", "kickflip.skateshop.dev", "skateshop.dev"),
      "kickflip--sub",
    );
    assert.equal(
      getStoreSegment("kickflip", "kickflip.localhost:3000", "localhost"),
      "kickflip--sub-3000",
    );
  });

  test("marks a store path on the root domain with its port", () => {
    assert.equal(
      getStoreSegment("kickflip", "www.skateshop.dev", "skateshop.dev"),
      "kickflip--root",
    );
    assert.equal(
      getStoreSegment("kickflip", "localhost:3000", "localhost"),
      "kickflip--root-3000",
    );
  });

  test("marks a store path on any other host", () => {
    assert.equal(
      getStoreSegment(
        "kickflip",
        "skateshop-git-main.vercel.app",
        "skateshop.dev",
      ),
      "kickflip--path",
    );
    assert.equal(
      getStoreSegment("kickflip", "rayo.skateshop.dev", "skateshop.dev"),
      "kickflip--path",
    );
  });
});

describe("parseStoreSegment", () => {
  test("links from the root on the store's subdomain", () => {
    assert.deepEqual(parseStoreSegment("kickflip--sub-3000", "localhost"), {
      slug: "kickflip",
      basePath: "",
      canonicalBase: "",
      origin: "http://kickflip.localhost:3000",
    });
  });

  test("links through the store path with the subdomain as canonical", () => {
    assert.deepEqual(parseStoreSegment("kickflip--root", "skateshop.dev"), {
      slug: "kickflip",
      basePath: "/s/kickflip",
      canonicalBase: "https://kickflip.skateshop.dev",
      origin: "https://skateshop.dev",
    });
    assert.deepEqual(parseStoreSegment("kickflip--path", "skateshop.dev"), {
      slug: "kickflip",
      basePath: "/s/kickflip",
      canonicalBase: "/s/kickflip",
      origin: undefined,
    });
  });

  test("rejects a segment the proxy never writes", () => {
    assert.equal(parseStoreSegment("kickflip", "skateshop.dev"), null);
    assert.equal(
      parseStoreSegment("kickflip--sub--root-3000", "skateshop.dev"),
      null,
    );
    assert.equal(parseStoreSegment("kickflip--other", "skateshop.dev"), null);
  });
});
