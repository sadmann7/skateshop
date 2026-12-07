import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  canRouteDomains,
  createDomainRouteLookup,
  createEdgeConfigRouteStore,
  createLocalRouteStore,
  getDomainRouteKey,
} from "./domain-routes.ts";

describe("getDomainRouteKey", () => {
  test("keeps each environment's routes apart in Edge Config's key format", () => {
    assert.equal(
      getDomainRouteKey("shop.brand.com", { VERCEL_ENV: "production" }),
      "domain_production_shop_brand_com",
    );
    assert.equal(
      getDomainRouteKey("shop.brand.com", { VERCEL_ENV: "preview" }),
      "domain_preview_shop_brand_com",
    );
    assert.equal(
      getDomainRouteKey("xn--caf-dma.com", {}),
      "domain_development_xn--caf-dma_com",
    );
    assert.match(getDomainRouteKey("a-b.c.d.example", {}), /^[\w-]+$/);
  });
});

describe("createDomainRouteLookup", () => {
  test("reads each host once a minute, and misses for less", async () => {
    let now = 0;
    const reads: string[] = [];
    const routes = new Map([
      [getDomainRouteKey("shop.kickflip.test", {}), "kickflip"],
    ]);
    const lookup = createDomainRouteLookup(
      {
        async read(key) {
          reads.push(key);
          return routes.get(key);
        },
      },
      { now: () => now, env: {} },
    );

    assert.equal(await lookup("shop.kickflip.test"), "kickflip");
    assert.equal(await lookup("unknown.test"), null);
    now = 14_000;
    assert.equal(await lookup("shop.kickflip.test"), "kickflip");
    assert.equal(await lookup("unknown.test"), null);
    assert.equal(reads.length, 2);

    now = 16_000;
    assert.equal(await lookup("unknown.test"), null);
    assert.equal(reads.length, 3);

    routes.clear();
    now = 61_000;
    assert.equal(await lookup("shop.kickflip.test"), null);
    assert.equal(reads.length, 4);
  });

  test("keeps the last answer when the store can't be read", async () => {
    let now = 0;
    let isDown = false;
    const lookup = createDomainRouteLookup(
      {
        async read() {
          if (isDown) throw new Error("Edge Config unavailable");
          return "kickflip";
        },
      },
      { now: () => now, env: {} },
    );
    assert.equal(await lookup("shop.kickflip.test"), "kickflip");
    isDown = true;
    now = 120_000;
    const { error } = console;
    console.error = () => {};
    try {
      assert.equal(await lookup("shop.kickflip.test"), "kickflip");
      assert.equal(await lookup("never-seen.test"), null);
    } finally {
      console.error = error;
    }
  });
});

describe("createLocalRouteStore", () => {
  test("adds and removes routes in this process", async () => {
    const store = createLocalRouteStore();
    await store.write("domain_development_shop_a_test", "kickflip");
    assert.equal(
      await createLocalRouteStore().read("domain_development_shop_a_test"),
      "kickflip",
    );
    await store.write("domain_development_shop_a_test", null);
    assert.equal(await store.read("domain_development_shop_a_test"), undefined);
  });
});

describe("createEdgeConfigRouteStore", () => {
  const connection =
    "https://edge-config.vercel.com/ecfg_abc123?token=00000000-0000-0000-0000-000000000000";

  test("upserts and deletes routes through the Vercel API", async () => {
    const requests: { url: string; body: unknown; method?: string }[] = [];
    const store = createEdgeConfigRouteStore(
      connection,
      { VERCEL_TOKEN: "token", VERCEL_TEAM_ID: "team_1" },
      async (url, init) => {
        requests.push({
          url: url instanceof Request ? url.url : url.toString(),
          method: init?.method,
          body: JSON.parse(typeof init?.body === "string" ? init.body : "null"),
        });
        return new Response("{}", { status: 200 });
      },
    );
    await store.write("domain_production_shop_brand_com", "kickflip");
    await store.write("domain_production_shop_brand_com", null);

    assert.equal(
      requests[0]?.url,
      "https://api.vercel.com/v1/edge-config/ecfg_abc123/items?teamId=team_1",
    );
    assert.equal(requests[0]?.method, "PATCH");
    assert.deepEqual(requests[0]?.body, {
      items: [
        {
          operation: "upsert",
          key: "domain_production_shop_brand_com",
          value: "kickflip",
        },
      ],
    });
    assert.deepEqual(requests[1]?.body, {
      items: [{ operation: "delete", key: "domain_production_shop_brand_com" }],
    });
  });

  test("fails loudly without a token or when Vercel refuses", async () => {
    const offline = createEdgeConfigRouteStore(connection, {}, async () => {
      throw new Error("no request expected");
    });
    await assert.rejects(offline.write("key", "kickflip"), /VERCEL_TOKEN/);

    const refusing = createEdgeConfigRouteStore(
      connection,
      { VERCEL_TOKEN: "token" },
      async () => new Response("{}", { status: 403 }),
    );
    await assert.rejects(refusing.write("key", "kickflip"), /403/);
  });
});

describe("canRouteDomains", () => {
  test("needs Edge Config outside development", () => {
    assert.equal(canRouteDomains({}), true);
    assert.equal(canRouteDomains({ VERCEL_ENV: "preview" }), false);
    assert.equal(canRouteDomains({ NODE_ENV: "production" }), false);
    assert.equal(
      canRouteDomains({ VERCEL_ENV: "production", EDGE_CONFIG: connection() }),
      true,
    );
  });
});

function connection() {
  return "https://edge-config.vercel.com/ecfg_abc123?token=t";
}
