import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import { archiveStore, createStore, getMemberStore } from "./dashboard.ts";
import {
  claimStoreDomain,
  claimVerifyAttempt,
  getStoreDomain,
  maxDomainAddsPerHour,
  maxVerifyAttemptsPerHour,
  releaseStoreDomain,
  setStoreDomainVerified,
} from "./domains.ts";
import { storeDomains } from "./schema/index.ts";
import { getStoreBySlug } from "./storefront.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

async function storeId(slug: string) {
  const store = await getStoreBySlug(db, slug);
  assert.ok(store);
  return store.id;
}

async function claim(storeSlug: string, hostname: string, now?: Date) {
  const result = await claimStoreDomain(
    db,
    await storeId(storeSlug),
    hostname,
    now,
  );
  return result;
}

describe("store domains", () => {
  test("gives a store one domain and keeps it from other stores", async () => {
    const kickflip = await storeId("kickflip");
    const claimed = await claim("kickflip", "shop.kickflip.test");
    assert.ok(claimed.domain);
    assert.equal(claimed.domain.hostname, "shop.kickflip.test");
    assert.equal(claimed.domain.verifiedAt, null);

    assert.deepEqual(await claim("kickflip", "other.kickflip.test"), {
      error: "has-domain",
    });
    assert.deepEqual(await claim("rayo", "shop.kickflip.test"), {
      error: "taken",
    });
    assert.equal(
      (await getStoreDomain(db, kickflip))?.hostname,
      "shop.kickflip.test",
    );
    assert.equal(await getStoreDomain(db, await storeId("rayo")), null);

    assert.equal(
      await releaseStoreDomain(db, await storeId("rayo"), claimed.domain.id),
      null,
    );
    assert.deepEqual(
      await releaseStoreDomain(db, kickflip, claimed.domain.id),
      { hostname: "shop.kickflip.test" },
    );
    assert.equal(await getStoreDomain(db, kickflip), null);

    const reclaimed = await claim("rayo", "shop.kickflip.test");
    assert.ok(reclaimed.domain);
    await releaseStoreDomain(db, await storeId("rayo"), reclaimed.domain.id);
  });

  test("caps how many domains a store adds an hour", async () => {
    const rayo = await storeId("rayo");
    const start = new Date("2099-12-01T10:00:00Z");
    for (let index = 0; index < maxDomainAddsPerHour - 1; index++) {
      const claimed = await claimStoreDomain(
        db,
        rayo,
        `try-${index}.rayo.test`,
        new Date(start.getTime() + index * 1000),
      );
      assert.ok(claimed.domain);
      await releaseStoreDomain(db, rayo, claimed.domain.id);
    }
    const lastInWindow = await claimStoreDomain(
      db,
      rayo,
      "last.rayo.test",
      new Date(start.getTime() + 10_000),
    );
    assert.ok(lastInWindow.domain);
    await releaseStoreDomain(db, rayo, lastInWindow.domain.id);

    assert.deepEqual(
      await claimStoreDomain(
        db,
        rayo,
        "too-many.rayo.test",
        new Date(start.getTime() + 20_000),
      ),
      { error: "rate-limited" },
    );
    const nextHour = await claimStoreDomain(
      db,
      rayo,
      "next-hour.rayo.test",
      new Date(start.getTime() + 61 * 60 * 1000),
    );
    assert.ok(nextHour.domain);
    await releaseStoreDomain(db, rayo, nextHour.domain.id);
  });

  test("refuses hostnames that aren't lowercase domain names", async () => {
    const kickflip = await storeId("kickflip");
    for (const hostname of [
      "Shop.Kickflip.test",
      "localhost",
      "shop..kickflip.test",
      "-shop.kickflip.test",
      "*.kickflip.test",
      "shop.kickflip.test.",
    ]) {
      await assert.rejects(
        db.insert(storeDomains).values({ storeId: kickflip, hostname }),
        hostname,
      );
    }
  });

  test("records verification once, and lets it lapse", async () => {
    const kickflip = await storeId("kickflip");
    const claimed = await claimStoreDomain(db, kickflip, "kickflip.example");
    assert.ok(claimed.domain);
    const { id } = claimed.domain;

    assert.equal(await setStoreDomainVerified(db, kickflip, id, true), true);
    assert.equal(await setStoreDomainVerified(db, kickflip, id, true), false);
    assert.ok((await getStoreDomain(db, kickflip))?.verifiedAt);
    assert.equal(
      await setStoreDomainVerified(db, await storeId("rayo"), id, false),
      false,
    );
    assert.equal(await setStoreDomainVerified(db, kickflip, id, false), true);
    assert.equal((await getStoreDomain(db, kickflip))?.verifiedAt, null);

    await releaseStoreDomain(db, kickflip, id);
  });

  test("asks the host to verify at most once per interval", async () => {
    const kickflip = await storeId("kickflip");
    const claimed = await claimStoreDomain(
      db,
      kickflip,
      "verify.kickflip.test",
    );
    assert.ok(claimed.domain);
    const { id } = claimed.domain;
    const now = new Date("2026-12-01T10:00:00Z");
    const later = (ms: number) => new Date(now.getTime() + ms);

    assert.equal(await claimVerifyAttempt(db, kickflip, id, 60_000, now), true);
    assert.equal(
      await claimVerifyAttempt(db, kickflip, id, 60_000, later(30_000)),
      false,
    );
    assert.equal(
      await claimVerifyAttempt(
        db,
        await storeId("rayo"),
        id,
        60_000,
        later(90_000),
      ),
      false,
    );
    assert.equal(
      await claimVerifyAttempt(db, kickflip, id, 60_000, later(90_000)),
      true,
    );

    await releaseStoreDomain(db, kickflip, id);
  });

  test("gives a store's owner its domain only while verified", async () => {
    const ownerId = "user_domain_links";
    await createStore(db, {
      name: "Linked",
      slug: "linked-shop",
      country: "us",
      currency: "usd",
      locales: ["en"],
      defaultLocale: "en",
      ownerId,
    });
    const ownerStore = () => getMemberStore(db, ownerId, "linked-shop");
    const store = await ownerStore();
    assert.ok(store);
    assert.equal(store.verifiedDomain, null);

    const claimed = await claimStoreDomain(db, store.id, "linked.example");
    assert.ok(claimed.domain);
    assert.equal((await ownerStore())?.verifiedDomain, null);

    await setStoreDomainVerified(db, store.id, claimed.domain.id, true);
    assert.equal((await ownerStore())?.verifiedDomain, "linked.example");

    await releaseStoreDomain(db, store.id, claimed.domain.id);
    assert.equal((await ownerStore())?.verifiedDomain, null);
  });

  test("frees an archived store's domain for another store", async () => {
    const ownerId = "user_domain_archive";
    await createStore(db, {
      name: "Gone Soon",
      slug: "gone-soon",
      country: "us",
      currency: "usd",
      locales: ["en"],
      defaultLocale: "en",
      ownerId,
    });
    const store = await getMemberStore(db, ownerId, "gone-soon");
    assert.ok(store);
    assert.ok((await claimStoreDomain(db, store.id, "gone.example")).domain);

    assert.equal(await archiveStore(db, store.id, ownerId), true);
    assert.equal(await getStoreDomain(db, store.id), null);
    assert.deepEqual(await claimStoreDomain(db, store.id, "again.example"), {
      error: "not-found",
    });

    const claimed = await claim("rayo", "gone.example");
    assert.ok(claimed.domain);
    await releaseStoreDomain(db, await storeId("rayo"), claimed.domain.id);
  });

  test("counts every verification attempt against one hourly budget", async () => {
    const kickflip = await storeId("kickflip");
    const rayo = await storeId("rayo");
    const own = await claimStoreDomain(db, kickflip, "budget.kickflip.test");
    const other = await claimStoreDomain(db, rayo, "budget.rayo.test");
    assert.ok(own.domain && other.domain);
    const start = new Date("2098-01-01T00:00:00Z");
    const at = (minutes: number) =>
      new Date(start.getTime() + minutes * 60 * 1000);

    for (let minute = 0; minute < maxVerifyAttemptsPerHour; minute++) {
      assert.equal(
        await claimVerifyAttempt(
          db,
          kickflip,
          own.domain.id,
          30_000,
          at(minute + 0.5),
        ),
        true,
      );
    }
    assert.equal(
      await claimVerifyAttempt(db, kickflip, own.domain.id, 30_000, at(50)),
      false,
    );
    assert.equal(
      await claimVerifyAttempt(db, rayo, other.domain.id, 30_000, at(50)),
      false,
    );
    assert.equal(
      await claimVerifyAttempt(db, rayo, other.domain.id, 30_000, at(61)),
      true,
    );

    await releaseStoreDomain(db, kickflip, own.domain.id);
    await releaseStoreDomain(db, rayo, other.domain.id);
  });
});
