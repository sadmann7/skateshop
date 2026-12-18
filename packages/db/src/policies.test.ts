import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import { createStore, getMemberStore } from "./dashboard.ts";
import { savePage, setPageVisibility } from "./navigation.ts";
import {
  addStarterPolicyPages,
  listStorePolicies,
  type StarterPolicyDraft,
  storePolicyKinds,
} from "./policies.ts";
import { storePages, storePageTranslations } from "./schema/index.ts";
import { getStoreBySlug, listStorePolicyPages } from "./storefront.ts";
import { createTestDb } from "./testing.ts";

function drafts(suffix = ""): StarterPolicyDraft[] {
  return storePolicyKinds.map((kind) => ({
    kind,
    title: `${kind} title${suffix}`,
    slug: `${kind}-policy`,
    body: `<p>${kind} body</p>`,
  }));
}

describe("store policies", () => {
  let ctx: Awaited<ReturnType<typeof createTestDb>>;

  before(async () => {
    ctx = await createTestDb();
  });

  after(async () => {
    await ctx.client.close();
  });

  test("new stores get a hidden starter draft for each policy in the default locale", async () => {
    const created = await createStore(
      ctx.db,
      {
        ownerId: "user_policies",
        name: "Policy Starter",
        slug: "policy-starter",
        country: "de",
        currency: "eur",
        defaultLocale: "de",
        locales: ["de", "en"],
      },
      drafts(),
    );
    assert.equal(created.error, undefined);
    const store = await getMemberStore(
      ctx.db,
      "user_policies",
      "policy-starter",
    );
    assert.ok(store);

    const policies = await listStorePolicies(ctx.db, store.id, "de");
    assert.deepEqual(
      policies.map((policy) => [policy.kind, policy.status]),
      [
        ["terms", "draft"],
        ["privacy", "draft"],
        ["refund", "draft"],
        ["shipping", "draft"],
      ],
    );

    const pages = await ctx.db.query.storePages.findMany({
      where: eq(storePages.storeId, store.id),
      with: { translations: true },
    });
    assert.equal(pages.length, 4);
    for (const page of pages) {
      assert.equal(page.isVisible, false);
      assert.deepEqual(
        page.translations.map((translation) => translation.locale),
        ["de"],
      );
    }

    const storefrontStore = await getStoreBySlug(ctx.db, "policy-starter");
    assert.ok(storefrontStore);
    assert.deepEqual(
      await listStorePolicyPages(ctx.db, storefrontStore, "de", [
        ...storePolicyKinds,
      ]),
      [],
    );
  });

  test("adds only missing policies, picks a free slug and leaves other stores alone", async () => {
    const store = await getMemberStore(
      ctx.db,
      "user_policies",
      "policy-starter",
    );
    const kickflip = await getStoreBySlug(ctx.db, "kickflip");
    assert.ok(store);
    assert.ok(kickflip);

    const kickflipBefore = await listStorePolicies(ctx.db, kickflip.id, "en");
    const privacy = kickflipBefore.find((policy) => policy.kind === "privacy");
    assert.ok(privacy);

    assert.deepEqual(
      await addStarterPolicyPages(ctx.db, store.id, "de", drafts(" again")),
      [],
    );

    const terms = (await listStorePolicies(ctx.db, store.id, "de")).find(
      (policy) => policy.kind === "terms",
    );
    assert.ok(terms?.pageId);
    const removed = await savePage(ctx.db, store.id, terms.pageId, {
      locale: "de",
      title: "Old terms",
      slug: "terms-policy",
      body: "",
      kind: null,
    });
    assert.equal(removed.error, undefined);

    assert.deepEqual(
      await addStarterPolicyPages(ctx.db, store.id, "de", drafts(" again")),
      ["terms"],
    );
    const policies = await listStorePolicies(ctx.db, store.id, "de");
    const newTerms = policies.find((policy) => policy.kind === "terms");
    assert.equal(newTerms?.status, "draft");
    assert.equal(newTerms?.title, "terms title again");
    assert.ok(newTerms.pageId);
    const translation = await ctx.db.query.storePageTranslations.findFirst({
      where: eq(storePageTranslations.pageId, newTerms.pageId),
    });
    assert.equal(translation?.slug, "terms-policy-2");

    assert.deepEqual(
      await listStorePolicies(ctx.db, kickflip.id, "en"),
      kickflipBefore,
    );
  });

  test("lists a published policy for buyers once it is shown", async () => {
    const store = await getMemberStore(
      ctx.db,
      "user_policies",
      "policy-starter",
    );
    const storefrontStore = await getStoreBySlug(ctx.db, "policy-starter");
    assert.ok(store);
    assert.ok(storefrontStore);
    const refund = (await listStorePolicies(ctx.db, store.id, "de")).find(
      (policy) => policy.kind === "refund",
    );
    assert.ok(refund?.pageId);

    await setPageVisibility(ctx.db, store.id, refund.pageId, true);

    assert.equal(
      (await listStorePolicies(ctx.db, store.id, "de")).find(
        (policy) => policy.kind === "refund",
      )?.status,
      "published",
    );
    assert.deepEqual(
      await listStorePolicyPages(ctx.db, storefrontStore, "en", [
        ...storePolicyKinds,
      ]),
      [
        {
          kind: "refund",
          title: "refund title",
          slug: "refund-policy",
          locale: "de",
        },
      ],
    );
  });
});
