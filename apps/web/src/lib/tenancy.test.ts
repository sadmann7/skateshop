import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  applyStoreDomain,
  decodeSegment,
  getCustomDomainHostname,
  getDomainStoreSegment,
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

  test("reads the store before `---` on a Vercel preview host", () => {
    assert.equal(
      getStoreSlugFromHost(
        "kickflip---skateshop-a1b2c3d4e-sadmann7s-projects.vercel.app",
        "skateshop.dev",
      ),
      "kickflip",
    );
    assert.equal(
      getStoreSlugFromHost("Rayo---Skateshop-git-main.vercel.app", "localhost"),
      "rayo",
    );
    for (const host of [
      "---skateshop-git-main.vercel.app",
      "kickflip---evil.example",
      "kickflip---skateshop.dev",
    ]) {
      assert.equal(getStoreSlugFromHost(host, "skateshop.dev"), null, host);
    }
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
    assert.equal(
      origin("kickflip---skateshop-git-main.vercel.app"),
      "https://kickflip---skateshop-git-main.vercel.app",
    );
    assert.equal(origin("rayo---skateshop-git-main.vercel.app"), null);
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
  const kickflip = { slug: "kickflip", verifiedDomain: null };
  const withDomain = { slug: "kickflip", verifiedDomain: "shop.kickflip.test" };

  test("links to the store's subdomain from the platform domain", () => {
    assert.equal(
      getStoreUrl(kickflip, "skateshop.dev", "skateshop.dev"),
      "https://kickflip.skateshop.dev",
    );
    assert.equal(
      getStoreUrl(kickflip, "www.skateshop.dev", "skateshop.dev"),
      "https://kickflip.skateshop.dev",
    );
    assert.equal(
      getStoreUrl({ slug: "kickflip" }, "localhost:3000", "localhost"),
      "http://kickflip.localhost:3000",
    );
  });

  test("links to a verified custom domain instead of the subdomain", () => {
    assert.equal(
      getStoreUrl(withDomain, "skateshop.dev", "skateshop.dev"),
      "https://shop.kickflip.test",
    );
    assert.equal(
      getStoreUrl(withDomain, "localhost:3000", "localhost"),
      "http://shop.kickflip.test:3000",
    );
  });

  test("links to the store's host on a preview deployment", () => {
    const deployment = "skateshop-a1b2c3d4e-sadmann7s-projects.vercel.app";
    const branch =
      "skateshop-git-sadman-base-580-store-subdomains-sadmann7s-projects.vercel.app";
    for (const store of [kickflip, withDomain]) {
      assert.equal(
        getStoreUrl(store, deployment, "skateshop.dev", [deployment, branch]),
        `https://kickflip---${deployment}`,
      );
      assert.equal(
        getStoreUrl(store, branch, "skateshop.dev", [deployment, branch]),
        `https://kickflip---${deployment}`,
      );
    }
  });

  test("keeps the store path where no store host fits", () => {
    const branch =
      "skateshop-git-sadman-base-580-store-subdomains-sadmann7s-projects.vercel.app";
    assert.equal(
      getStoreUrl(kickflip, branch, "skateshop.dev", [branch]),
      "/s/kickflip",
    );
    assert.equal(
      getStoreUrl(kickflip, "preview.example", "skateshop.dev", []),
      "/s/kickflip",
    );
    assert.equal(getStoreUrl(kickflip, "", "skateshop.dev", []), "/s/kickflip");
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
      form: "sub",
      port: ":3000",
      basePath: "",
      canonicalBase: "",
      origin: "http://kickflip.localhost:3000",
    });
  });

  test("links from the root on a preview host with the subdomain as canonical", () => {
    assert.equal(
      getStoreSegment(
        "kickflip",
        "kickflip---skateshop-git-main.vercel.app",
        "skateshop.dev",
      ),
      "kickflip--preview",
    );
    assert.deepEqual(parseStoreSegment("kickflip--preview", "skateshop.dev"), {
      slug: "kickflip",
      form: "preview",
      port: "",
      basePath: "",
      canonicalBase: "https://kickflip.skateshop.dev",
      origin: undefined,
    });
  });

  test("links through the store path with the subdomain as canonical", () => {
    assert.deepEqual(parseStoreSegment("kickflip--root", "skateshop.dev"), {
      slug: "kickflip",
      form: "root",
      port: "",
      basePath: "/s/kickflip",
      canonicalBase: "https://kickflip.skateshop.dev",
      origin: "https://skateshop.dev",
    });
    assert.deepEqual(parseStoreSegment("kickflip--path", "skateshop.dev"), {
      slug: "kickflip",
      form: "path",
      port: "",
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

describe("getCustomDomainHostname", () => {
  const deployments = ["skateshop-git-main.vercel.app"];

  test("reads a host that isn't the platform's", () => {
    assert.equal(
      getCustomDomainHostname("shop.brand.com", "skateshop.dev", deployments),
      "shop.brand.com",
    );
    assert.equal(
      getCustomDomainHostname("Brand.com:3000", "localhost", []),
      "brand.com",
    );
    assert.equal(
      getCustomDomainHostname("shop.brand.com.", "skateshop.dev", deployments),
      "shop.brand.com",
    );
    assert.equal(
      getCustomDomainHostname("skateshop.dev.", "skateshop.dev", deployments),
      null,
    );
  });

  test("leaves the platform, its subdomains and bare addresses alone", () => {
    for (const host of [
      "skateshop.dev",
      "www.skateshop.dev",
      "kickflip.skateshop.dev",
      "skateshop-git-main.vercel.app",
      "skateshop-abc123-team.vercel.app",
      "localhost:3000",
      "127.0.0.1:3000",
      "[::1]:3000",
      "10.0.0.8",
      "",
      "bad host",
    ]) {
      assert.equal(
        getCustomDomainHostname(host, "skateshop.dev", deployments),
        null,
        host,
      );
    }
  });
});

describe("getDomainStoreSegment", () => {
  test("marks a request on the store's own domain, with its port", () => {
    assert.equal(
      getDomainStoreSegment("kickflip", "shop.brand.com"),
      "kickflip--domain",
    );
    assert.equal(
      getDomainStoreSegment("kickflip", "shop.brand.test:3000"),
      "kickflip--domain-3000",
    );
    assert.deepEqual(parseStoreSegment("kickflip--domain", "skateshop.dev"), {
      slug: "kickflip",
      form: "domain",
      port: "",
      basePath: "",
      canonicalBase: "",
      origin: undefined,
    });
  });
});

function links(segment: string) {
  const parsed = parseStoreSegment(segment, "skateshop.dev");
  assert.ok(parsed);
  return parsed;
}

describe("applyStoreDomain", () => {
  const verified = { hostname: "shop.brand.com", isVerified: true };
  const pending = { hostname: "shop.brand.com", isVerified: false };

  test("makes a verified domain canonical on every host", () => {
    for (const segment of [
      "kickflip--sub",
      "kickflip--root",
      "kickflip--path",
      "kickflip--domain",
    ]) {
      assert.equal(
        applyStoreDomain(links(segment), verified, "skateshop.dev")
          ?.canonicalBase,
        "https://shop.brand.com",
        segment,
      );
    }
    assert.deepEqual(
      applyStoreDomain(links("kickflip--domain"), verified, "skateshop.dev"),
      {
        slug: "kickflip",
        form: "domain",
        port: "",
        basePath: "",
        canonicalBase: "https://shop.brand.com",
        origin: "https://shop.brand.com",
      },
    );
  });

  test("keeps the platform's links until the domain verifies", () => {
    assert.deepEqual(
      applyStoreDomain(links("kickflip--sub"), pending, "skateshop.dev"),
      links("kickflip--sub"),
    );
    assert.deepEqual(
      applyStoreDomain(links("kickflip--path"), null, "skateshop.dev"),
      links("kickflip--path"),
    );
  });

  test("refuses to render on a domain the store no longer holds", () => {
    assert.equal(
      applyStoreDomain(links("kickflip--domain"), null, "skateshop.dev"),
      null,
    );
  });
});
