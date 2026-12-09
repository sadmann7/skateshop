import { createDomainClient, DomainSdkError } from "@opencoredev/domain-sdk";
import { createMockDomain } from "@opencoredev/domain-sdk/testing";
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  createDomains,
  createLocalProvider,
  domainProviders,
  getDomainProviderName,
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
    assert.equal(
      getDomainErrorKind(
        new DomainSdkError("DOMAIN_CONFLICT", "taken", {
          cause: new DomainSdkError("INVALID_CONFIGURATION", "no origin"),
        }),
      ),
      "unavailable",
    );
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
    assert.throws(
      () => createDomains({ VERCEL_TOKEN: "token" }),
      /DOMAIN_PROVIDER=vercel needs VERCEL_PROJECT_ID, which is not set\./,
    );
  });

  test("builds the adapter DOMAIN_PROVIDER names from its own settings", () => {
    const settings = {
      vercel: { VERCEL_TOKEN: "token", VERCEL_PROJECT_ID: "prj_1" },
      cloudflare: {
        CLOUDFLARE_API_TOKEN: "token",
        CLOUDFLARE_ZONE_ID: "zone_1",
        CLOUDFLARE_CNAME_TARGET: "fallback.skateshop.dev",
      },
      netlify: { NETLIFY_AUTH_TOKEN: "token", NETLIFY_SITE_ID: "site_1" },
      render: { RENDER_API_KEY: "key", RENDER_SERVICE_ID: "srv_1" },
      railway: {
        RAILWAY_API_TOKEN: "token",
        RAILWAY_PROJECT_ID: "prj_1",
        RAILWAY_ENVIRONMENT_ID: "env_1",
        RAILWAY_SERVICE_ID: "srv_1",
      },
      bunny: { BUNNY_API_KEY: "key", BUNNY_PULL_ZONE_ID: "42" },
    } satisfies Record<keyof typeof domainProviders, Record<string, string>>;
    for (const [id, env] of Object.entries(settings)) {
      for (const environment of [{}, { VERCEL_ENV: "production" }]) {
        assert.equal(
          createDomains({ DOMAIN_PROVIDER: id, ...env, ...environment })
            ?.provider,
          id,
        );
      }
    }
    assert.equal(
      createDomains({ ...settings.vercel, ...settings.cloudflare })?.provider,
      "vercel",
    );
    assert.equal(
      createDomains({ DOMAIN_PROVIDER: " Cloudflare ", ...settings.cloudflare })
        ?.provider,
      "cloudflare",
    );
    assert.equal(getDomainProviderName({}), "Vercel");
  });

  test("names the settings a chosen provider is missing", () => {
    assert.throws(
      () => createDomains({ DOMAIN_PROVIDER: "fly" }),
      /DOMAIN_PROVIDER must be one of vercel, cloudflare, netlify, render, railway, bunny, not "fly"\./,
    );
    assert.throws(
      () =>
        createDomains({
          DOMAIN_PROVIDER: "cloudflare",
          CLOUDFLARE_API_TOKEN: "token",
          CLOUDFLARE_ZONE_ID: " ",
        }),
      /DOMAIN_PROVIDER=cloudflare needs CLOUDFLARE_ZONE_ID, CLOUDFLARE_CNAME_TARGET, which are not set\./,
    );
    assert.throws(
      () =>
        createDomains({ DOMAIN_PROVIDER: "cloudflare", VERCEL_ENV: "preview" }),
      /needs CLOUDFLARE_API_TOKEN, CLOUDFLARE_ZONE_ID, CLOUDFLARE_CNAME_TARGET/,
    );
    assert.throws(
      () => createDomains({ DOMAIN_PROVIDER: "railway", RAILWAY_API_TOKEN: "t" }),
      /needs RAILWAY_PROJECT_ID, RAILWAY_ENVIRONMENT_ID, RAILWAY_SERVICE_ID/,
    );
    assert.throws(
      () => createDomains({ DOMAIN_PROVIDER: "netlify" }),
      /DOMAIN_PROVIDER=netlify needs NETLIFY_AUTH_TOKEN, NETLIFY_SITE_ID/,
    );
    assert.throws(
      () => createDomains({ DOMAIN_PROVIDER: "cloudflare" }),
      /DOMAIN_PROVIDER=cloudflare needs CLOUDFLARE_CNAME_TARGET, which is not set\./,
    );
  });

  test("shows the chosen provider's records on local domains", async () => {
    const domains = createDomains({
      DOMAIN_PROVIDER: "cloudflare",
      CLOUDFLARE_CNAME_TARGET: "fallback.skateshop.dev",
    });
    assert.equal(domains?.provider, "memory");
    assert.equal(domains?.capabilities.apexDomains, false);
    const added = await domains!.add("shop.brand.com");
    assert.equal(getDomainState(added), "ownership");
    assert.deepEqual(
      getDomainRecords(added).map(({ type, name, value, purpose }) => ({
        type,
        name,
        value,
        purpose,
      })),
      [
        {
          type: "CNAME",
          name: "shop",
          value: "fallback.skateshop.dev",
          purpose: "routing",
        },
        {
          type: "TXT",
          name: "_cf-custom-hostname.shop",
          value: "00000000-0000-0000-0000-000000000000",
          purpose: "ownership",
        },
        {
          type: "TXT",
          name: "_acme-challenge.shop",
          value: "local-certificate-challenge",
          purpose: "certificate",
        },
      ],
    );
    await domains!.remove("shop.brand.com");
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
