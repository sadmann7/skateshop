import { createDomainClient, DomainSdkError } from "@opencoredev/domain-sdk";
import { createMockDomain } from "@opencoredev/domain-sdk/testing";
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  createDomains,
  createLocalProvider,
  getDomainErrorKind,
  getDomainRecords,
  getDomainState,
  getReservedDomainZones,
  isApexDomain,
  isCloudflareNameservers,
  parseDomainInput,
} from "./domains.ts";

describe("parseDomainInput", () => {
  test("accepts a hostname, a pasted URL and an internationalized name", () => {
    for (const [input, hostname] of [
      ["shop.brand.com", "shop.brand.com"],
      ["  Shop.Brand.COM ", "shop.brand.com"],
      ["https://shop.brand.com/products?x=1", "shop.brand.com"],
      ["brand.co.uk.", "brand.co.uk"],
      ["tienda.café.com", "tienda.xn--caf-dma.com"],
    ] as const) {
      assert.deepEqual(parseDomainInput(input, "skateshop.dev"), { hostname });
    }
  });

  test("refuses what isn't a domain an owner can point", () => {
    for (const input of [
      "",
      "brand",
      "localhost",
      "127.0.0.1",
      "co.uk",
      "shop.brand.com:8080",
      "*.brand.com",
      "user@brand.com",
      "brand.notarealtld",
    ]) {
      assert.deepEqual(
        parseDomainInput(input, "skateshop.dev"),
        { error: "invalid" },
        input,
      );
    }
  });

  test("keeps zones the platform's team owns out", () => {
    assert.deepEqual(
      parseDomainInput("shop.diceui.com", "skateshop.dev", ["diceui.com"]),
      { error: "platform" },
    );
    assert.deepEqual(
      parseDomainInput("diceui.com", "skateshop.dev", ["diceui.com"]),
      { error: "platform" },
    );
    assert.deepEqual(
      getReservedDomainZones("shop.skateshop.dev", {
        RESERVED_DOMAIN_ZONES:
          " diceui.com, Tablecn.com. ,https://shop.sadmn.com",
      }),
      ["skateshop.dev", "diceui.com", "tablecn.com", "shop.sadmn.com"],
    );
    assert.deepEqual(
      parseDomainInput("x.shop.sadmn.com", "skateshop.dev", ["shop.sadmn.com"]),
      { error: "platform" },
    );
    assert.deepEqual(
      parseDomainInput("blog.sadmn.com", "skateshop.dev", ["shop.sadmn.com"]),
      { hostname: "blog.sadmn.com" },
    );
    assert.deepEqual(getReservedDomainZones("localhost", {}), []);
  });

  test("keeps the platform's own domains out", () => {
    for (const input of [
      "skateshop.dev",
      "kickflip.skateshop.dev",
      "skateshop-git-main.vercel.app",
    ]) {
      assert.deepEqual(
        parseDomainInput(input, "skateshop.dev"),
        { error: "platform" },
        input,
      );
    }
  });
});

describe("isApexDomain", () => {
  test("tells an apex from a subdomain under any public suffix", () => {
    assert.equal(isApexDomain("brand.com"), true);
    assert.equal(isApexDomain("brand.co.uk"), true);
    assert.equal(isApexDomain("shop.brand.com"), false);
    assert.equal(isApexDomain("shop.brand.co.uk"), false);
  });
});

function vercelRecords(hostname: string, status: "pending" | "valid") {
  return [
    {
      type: "CNAME" as const,
      name: hostname,
      value: "d1d4fc829fe7bc7c.vercel-dns-017.com",
      purpose: "routing" as const,
      required: true,
      status,
    },
    {
      type: "CNAME" as const,
      name: hostname,
      value: "cname.vercel-dns.com",
      purpose: "routing" as const,
      required: false,
      status,
    },
    {
      type: "A" as const,
      name: hostname,
      value: "216.198.79.1",
      purpose: "routing" as const,
      required: true,
      status,
    },
  ];
}

describe("getDomainRecords", () => {
  test("shows a subdomain its CNAME, named relative to the zone", () => {
    const domain = createMockDomain({
      hostname: "shop.brand.co.uk",
      records: vercelRecords("shop.brand.co.uk", "pending"),
    });
    assert.deepEqual(getDomainRecords(domain), [
      {
        type: "CNAME",
        name: "shop",
        value: "d1d4fc829fe7bc7c.vercel-dns-017.com",
        purpose: "routing",
        isValid: false,
      },
    ]);
  });

  test("shows an apex its A record, and the ownership TXT when asked", () => {
    const domain = createMockDomain({
      hostname: "brand.com",
      status: "pending_verification",
      records: [
        ...vercelRecords("brand.com", "valid"),
        {
          type: "TXT",
          name: "_vercel.brand.com",
          value: "vc-domain-verify=brand.com,61eb769fd1e1b0d1",
          purpose: "ownership",
          required: true,
          status: "pending",
        },
      ],
    });
    assert.deepEqual(getDomainRecords(domain), [
      {
        type: "A",
        name: "@",
        value: "216.198.79.1",
        purpose: "routing",
        isValid: true,
      },
      {
        type: "TXT",
        name: "_vercel",
        value: "vc-domain-verify=brand.com,61eb769fd1e1b0d1",
        purpose: "ownership",
        isValid: false,
      },
    ]);
    assert.equal(getDomainState(domain), "ownership");
  });
});

describe("getDomainState", () => {
  test("waits on DNS until the host serves the domain", () => {
    for (const status of [
      "pending",
      "pending_dns",
      "pending_certificate",
      "misconfigured",
      "unknown",
    ] as const) {
      assert.equal(getDomainState({ status }), "pending", status);
    }
    assert.equal(getDomainState({ status: "active" }), "active");
    assert.equal(getDomainState({ status: "failed" }), "failed");
  });
});

describe("isCloudflareNameservers", () => {
  test("spots Cloudflare's nameservers", () => {
    assert.equal(
      isCloudflareNameservers([
        "ada.ns.cloudflare.com.",
        "bob.ns.cloudflare.com",
      ]),
      true,
    );
    assert.equal(
      isCloudflareNameservers(["ns1.vercel-dns.com", "ns-1.awsdns-00.com"]),
      false,
    );
    assert.equal(isCloudflareNameservers([]), false);
  });
});

describe("getDomainErrorKind", () => {
  test("turns provider errors into what an owner can act on", () => {
    assert.equal(
      getDomainErrorKind(new DomainSdkError("DOMAIN_CONFLICT", "taken")),
      "conflict",
    );
    assert.equal(
      getDomainErrorKind(new DomainSdkError("RATE_LIMITED", "slow down")),
      "rate-limited",
    );
    assert.equal(getDomainErrorKind(new Error("network")), "unavailable");
  });
});

describe("createDomains", () => {
  test("uses memory in development and nothing elsewhere without a token", () => {
    assert.equal(createDomains({})?.provider, "memory");
    assert.equal(
      createDomains({ VERCEL_ENV: "development" })?.provider,
      "memory",
    );
    assert.equal(createDomains({ VERCEL_ENV: "preview" }), null);
    assert.equal(createDomains({ VERCEL_ENV: "production" }), null);
    assert.equal(createDomains({ NODE_ENV: "production" }), null);
    assert.equal(
      createDomains({ VERCEL_TOKEN: "token", VERCEL_PROJECT_ID: "prj_1" })
        ?.provider,
      "vercel",
    );
    assert.throws(() => createDomains({ VERCEL_TOKEN: "token" }));
  });

  test("keeps local domains across a dev server restart, but not a removal", async () => {
    const provider = createLocalProvider();
    const domains = createDomainClient({ provider });
    const added = await domains.add("shop.brand.com");
    assert.equal(getDomainState(added), "pending");
    assert.deepEqual(
      getDomainRecords(added).map(({ type, name, value }) => ({
        type,
        name,
        value,
      })),
      [{ type: "CNAME", name: "shop", value: "cname.vercel-dns.com" }],
    );

    const restarted = createDomainClient({ provider: createLocalProvider() });
    assert.equal((await restarted.get("brand.com")).hostname, "brand.com");
    assert.equal(
      getDomainRecords(await restarted.get("brand.com"))[0]?.type,
      "A",
    );

    await domains.remove("shop.brand.com");
    await assert.rejects(domains.get("shop.brand.com"), /not configured/);
  });
});
