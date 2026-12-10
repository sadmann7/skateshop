import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import {
  deletePage,
  getOwnerNavigation,
  getOwnerPage,
  listOwnerPages,
  savePage,
  saveStoreNavigation,
  setPageVisibility,
} from "./navigation.ts";
import { storeLinks, storePages } from "./schema/index.ts";
import {
  getStoreBySlug,
  getStoreNavigation,
  getStorePage,
  listStorePolicyPages,
  listStoreSitemapEntries,
} from "./storefront.ts";
import { createTestDb } from "./testing.ts";

describe("store pages and navigation", () => {
  let ctx: Awaited<ReturnType<typeof createTestDb>>;

  before(async () => {
    ctx = await createTestDb();
  });

  after(async () => {
    await ctx.client.close();
  });

  test("creates, translates, falls back, hides and deletes store pages", async () => {
    const kickflip = await getStoreBySlug(ctx.db, "kickflip");
    const rayo = await getStoreBySlug(ctx.db, "rayo");
    assert.ok(kickflip);
    assert.ok(rayo);

    const created = await savePage(ctx.db, kickflip.id, null, {
      locale: "en",
      title: "Shipping",
      slug: "shipping",
      body: "<p>Orders ship within two working days.</p>",
      linkInFooterHelp: true,
      translations: [
        {
          locale: "es",
          title: "Envíos",
          slug: "envios",
          body: "<p>Los pedidos salen en dos días hábiles.</p>",
        },
      ],
    });
    assert.ok(created.pageId);

    const pages = await listOwnerPages(ctx.db, kickflip.id, "en");
    assert.equal(pages.length, 1);
    assert.equal(pages[0]?.title, "Shipping");
    assert.equal(pages[0]?.inFooter, true);
    assert.equal(pages[0]?.inHeader, false);
    assert.deepEqual(pages[0]?.translatedLocales, ["en", "es"]);

    const loadedOwner = await getOwnerPage(
      ctx.db,
      kickflip.id,
      created.pageId,
      "en",
    );
    assert.equal(loadedOwner?.isLinkedInFooterHelp, true);

    const spanishByEnglishSlug = await getStorePage(
      ctx.db,
      kickflip,
      "es",
      "shipping",
    );
    assert.equal(spanishByEnglishSlug?.title, "Envíos");
    assert.equal(spanishByEnglishSlug?.slug, "envios");
    assert.deepEqual(spanishByEnglishSlug?.slugs, {
      en: "shipping",
      es: "envios",
    });

    const untranslated = await savePage(ctx.db, kickflip.id, null, {
      locale: "en",
      title: "Returns",
      slug: "returns",
      body: "<p>Return within 30 days.</p>",
    });
    assert.ok(untranslated.pageId);

    const fallback = await getStorePage(ctx.db, kickflip, "es", "returns");
    assert.equal(fallback?.title, "Returns");
    assert.equal(fallback?.locale, "en");
    assert.equal(fallback?.slug, "returns");

    const clash = await savePage(ctx.db, kickflip.id, null, {
      locale: "en",
      title: "Another shipping",
      slug: "envios",
      body: "<p>Clash</p>",
    });
    assert.equal(clash.error, "slug-taken");

    const crossTenant = await getOwnerPage(
      ctx.db,
      rayo.id,
      created.pageId,
      "ar",
    );
    assert.equal(crossTenant, undefined);
    const crossUpdate = await savePage(ctx.db, rayo.id, created.pageId, {
      locale: "ar",
      title: "Hijack",
      slug: "hijack",
      body: "",
    });
    assert.equal(crossUpdate.error, "not-found");

    assert.equal(
      await setPageVisibility(ctx.db, kickflip.id, created.pageId, false),
      true,
    );
    assert.equal(
      await getStorePage(ctx.db, kickflip, "en", "shipping"),
      undefined,
    );

    const sitemapWhenHidden = await listStoreSitemapEntries(ctx.db, kickflip);
    assert.deepEqual(
      sitemapWhenHidden.pages.map((entry) => entry.slugs.en),
      ["returns"],
    );

    assert.equal(
      await setPageVisibility(ctx.db, kickflip.id, created.pageId, true),
      true,
    );
    assert.equal(await deletePage(ctx.db, rayo.id, untranslated.pageId), false);
    assert.equal(
      await deletePage(ctx.db, kickflip.id, untranslated.pageId),
      true,
    );
  });

  test("saves navigation links with tenant isolation, URL checks and locale resolution", async () => {
    const kickflip = await getStoreBySlug(ctx.db, "kickflip");
    const rayo = await getStoreBySlug(ctx.db, "rayo");
    assert.ok(kickflip);
    assert.ok(rayo);

    const [shippingPage] = await listOwnerPages(ctx.db, kickflip.id, "en");
    assert.ok(shippingPage);

    const rayoPage = await savePage(ctx.db, rayo.id, null, {
      locale: "ar",
      title: "الشحن",
      slug: "shipping",
      body: "<p>الشحن خلال يومين.</p>",
    });
    assert.ok(rayoPage.pageId);

    const crossStoreLink = await saveStoreNavigation(ctx.db, kickflip.id, {
      headerLinks: [
        { label: "Foreign", targetKind: "page", pageId: rayoPage.pageId },
      ],
      footerColumns: [],
      socialLinks: [],
    });
    assert.equal(crossStoreLink.error, "invalid-target");

    const badProtocol = await saveStoreNavigation(ctx.db, kickflip.id, {
      headerLinks: [
        { label: "Bad", targetKind: "url", url: "javascript:alert(1)" },
      ],
      footerColumns: [],
      socialLinks: [],
    });
    assert.equal(badProtocol.error, "invalid-url");

    const badPath = await saveStoreNavigation(ctx.db, kickflip.id, {
      headerLinks: [{ label: "Bad", targetKind: "path", url: "//evil.com" }],
      footerColumns: [],
      socialLinks: [],
    });
    assert.equal(badPath.error, "invalid-url");

    const httpUrl = await saveStoreNavigation(ctx.db, kickflip.id, {
      headerLinks: [
        { label: "Insecure", targetKind: "url", url: "http://example.com" },
      ],
      footerColumns: [],
      socialLinks: [],
    });
    assert.equal(httpUrl.error, "invalid-url");

    await assert.rejects(() =>
      ctx.db.insert(storeLinks).values({
        storeId: kickflip.id,
        placement: "header",
        label: "Direct SQL bypass",
        targetKind: "url",
        url: "http://example.com",
      }),
    );

    const saved = await saveStoreNavigation(ctx.db, kickflip.id, {
      headerLinks: [
        {
          label: "Shop all",
          labels: { es: "Ver todo" },
          targetKind: "path",
          url: "/",
          isVisible: true,
        },
        {
          label: "Shipping",
          targetKind: "page",
          pageId: shippingPage.id,
          isVisible: true,
        },
        {
          label: "Hidden link",
          targetKind: "path",
          url: "/search",
          isVisible: false,
        },
      ],
      footerColumns: [
        {
          heading: "Help",
          headingLabels: { es: "Ayuda" },
          links: [
            {
              label: "Shipping",
              targetKind: "page",
              pageId: shippingPage.id,
              isVisible: true,
            },
          ],
        },
      ],
      socialLinks: [
        { platform: "instagram", url: "https://instagram.com/kickflipsupply" },
      ],
    });
    assert.equal(saved.ok, true);

    const navEs = await getStoreNavigation(ctx.db, kickflip, "es");
    assert.equal(navEs.headerLinks.length, 2);
    assert.equal(navEs.headerLinks[0]?.label, "Ver todo");
    assert.equal(navEs.headerLinks[0]?.labelLocale, "es");
    assert.equal(navEs.headerLinks[1]?.label, "Envíos");
    assert.equal(navEs.headerLinks[1]?.href, "/pages/envios");
    assert.equal(navEs.footerColumns[0]?.heading, "Ayuda");
    assert.equal(navEs.footerColumns[0]?.headingLocale, "es");
    assert.equal(navEs.footerColumns[0]?.links[0]?.href, "/pages/envios");
    assert.deepEqual(navEs.socialLinks, [
      {
        platform: "instagram",
        label: "Instagram",
        shortLabel: "IG",
        href: "https://instagram.com/kickflipsupply",
      },
    ]);

    const renamed = await savePage(ctx.db, kickflip.id, shippingPage.id, {
      locale: "en",
      title: "Shipping & delivery",
      slug: "shipping",
      body: "<p>Orders ship within two working days.</p>",
      linkInFooterHelp: true,
      translations: [
        {
          locale: "es",
          title: "Envíos",
          slug: "envios",
          body: "<p>Los pedidos salen en dos días hábiles.</p>",
        },
      ],
    });
    assert.equal(renamed.pageId, shippingPage.id);

    const navEnAfterRename = await getStoreNavigation(ctx.db, kickflip, "en");
    assert.equal(navEnAfterRename.headerLinks[1]?.label, "Shipping & delivery");
    assert.equal(
      navEnAfterRename.footerColumns[0]?.links[0]?.label,
      "Shipping & delivery",
    );

    const navEsAfterRename = await getStoreNavigation(ctx.db, kickflip, "es");
    assert.equal(navEsAfterRename.headerLinks[1]?.label, "Envíos");
    assert.equal(navEsAfterRename.headerLinks[1]?.labelLocale, "es");
    assert.equal(navEsAfterRename.footerColumns[0]?.links[0]?.label, "Envíos");

    const ownerNav = await getOwnerNavigation(ctx.db, kickflip.id, "en");
    assert.equal(ownerNav.headerLinks.length, 3);
    assert.equal(ownerNav.headerLinks[1]?.label, "Shipping & delivery");
    assert.equal(ownerNav.headerLinks[2]?.isVisible, false);
    assert.deepEqual(ownerNav.footerColumns[0]?.headingLabels, { es: "Ayuda" });

    const fullFooter = await saveStoreNavigation(ctx.db, kickflip.id, {
      headerLinks: [],
      footerColumns: [
        {
          heading: "One",
          links: [{ label: "A", targetKind: "path", url: "/" }],
        },
        {
          heading: "Two",
          links: [{ label: "B", targetKind: "path", url: "/" }],
        },
        {
          heading: "Three",
          links: [{ label: "C", targetKind: "path", url: "/" }],
        },
        {
          heading: "Four",
          links: [{ label: "D", targetKind: "path", url: "/" }],
        },
      ],
      socialLinks: [],
    });
    assert.equal(fullFooter.ok, true);

    const footerFullSave = await savePage(
      ctx.db,
      kickflip.id,
      shippingPage.id,
      {
        locale: "en",
        title: "Shipping & delivery",
        slug: "shipping",
        body: "<p>Orders ship within two working days.</p>",
        linkInFooterHelp: true,
      },
    );
    assert.equal(footerFullSave.error, "footer-full");
  });
  test("keeps one terms page and one privacy page per store", async () => {
    const kickflip = await getStoreBySlug(ctx.db, "kickflip");
    const rayo = await getStoreBySlug(ctx.db, "rayo");
    assert.ok(kickflip);
    assert.ok(rayo);

    const terms = await savePage(ctx.db, kickflip.id, null, {
      locale: "en",
      title: "Terms",
      slug: "kind-terms",
      body: "",
      kind: "terms",
    });
    assert.ok(terms.pageId);
    const page = await getOwnerPage(ctx.db, kickflip.id, terms.pageId, "en");
    assert.equal(page?.kind, "terms");

    const secondTerms = await savePage(ctx.db, kickflip.id, null, {
      locale: "en",
      title: "More terms",
      slug: "kind-more-terms",
      body: "",
      kind: "terms",
    });
    assert.equal(secondTerms.error, "kind-taken");

    const privacy = await savePage(ctx.db, kickflip.id, null, {
      locale: "en",
      title: "Privacy",
      slug: "kind-privacy",
      body: "",
      kind: "privacy",
    });
    assert.ok(privacy.pageId);
    const switched = await savePage(ctx.db, kickflip.id, privacy.pageId, {
      locale: "en",
      title: "Privacy",
      slug: "kind-privacy",
      body: "",
      kind: "terms",
    });
    assert.equal(switched.error, "kind-taken");

    const otherStoreTerms = await savePage(ctx.db, rayo.id, null, {
      locale: "ar",
      title: "الشروط",
      slug: "kind-terms",
      body: "",
      kind: "terms",
    });
    assert.ok(otherStoreTerms.pageId);

    const untouched = await savePage(ctx.db, kickflip.id, terms.pageId, {
      locale: "en",
      title: "Terms of service",
      slug: "kind-terms",
      body: "",
    });
    assert.ok(untouched.pageId);
    assert.equal(
      (await getOwnerPage(ctx.db, kickflip.id, terms.pageId, "en"))?.kind,
      "terms",
    );

    const cleared = await savePage(ctx.db, kickflip.id, terms.pageId, {
      locale: "en",
      title: "Terms of service",
      slug: "kind-terms",
      body: "",
      kind: null,
    });
    assert.ok(cleared.pageId);
    const reassigned = await savePage(ctx.db, kickflip.id, privacy.pageId, {
      locale: "en",
      title: "Privacy",
      slug: "kind-privacy",
      body: "",
      kind: "terms",
    });
    assert.ok(reassigned.pageId);

    const untyped = await savePage(ctx.db, kickflip.id, null, {
      locale: "en",
      title: "Untyped",
      slug: "kind-untyped",
      body: "",
    });
    const untypedTwo = await savePage(ctx.db, kickflip.id, null, {
      locale: "en",
      title: "Untyped two",
      slug: "kind-untyped-two",
      body: "",
      kind: null,
    });
    assert.ok(untyped.pageId);
    assert.ok(untypedTwo.pageId);
  });
  test("lists a store's visible policy pages in the asked order and locale", async () => {
    const kickflip = await getStoreBySlug(ctx.db, "kickflip");
    const rayo = await getStoreBySlug(ctx.db, "rayo");
    assert.ok(kickflip);
    assert.ok(rayo);
    await ctx.db
      .update(storePages)
      .set({ kind: null })
      .where(eq(storePages.storeId, kickflip.id));

    const privacy = await savePage(ctx.db, kickflip.id, null, {
      locale: "en",
      title: "Privacy policy",
      slug: "policy-privacy",
      body: "",
      kind: "privacy",
      translations: [
        {
          locale: "es",
          title: "Política de privacidad",
          slug: "politica-privacidad",
          body: "",
        },
      ],
    });
    const refund = await savePage(ctx.db, kickflip.id, null, {
      locale: "en",
      title: "Refund policy",
      slug: "policy-refund",
      body: "",
      kind: "refund",
      isVisible: false,
    });
    const shipping = await savePage(ctx.db, kickflip.id, null, {
      locale: "en",
      title: "Shipping policy",
      slug: "policy-shipping",
      body: "",
      kind: "shipping",
    });
    await savePage(ctx.db, rayo.id, null, {
      locale: "ar",
      title: "الشروط",
      slug: "policy-terms",
      body: "",
      kind: "terms",
    });
    assert.ok(privacy.pageId && refund.pageId && shipping.pageId);

    const kinds = ["terms", "privacy", "refund"] as const;
    assert.deepEqual(
      await listStorePolicyPages(ctx.db, kickflip, "es", [...kinds]),
      [
        {
          kind: "privacy",
          title: "Política de privacidad",
          slug: "politica-privacidad",
          locale: "es",
        },
      ],
    );

    const terms = await savePage(ctx.db, kickflip.id, null, {
      locale: "en",
      title: "Terms of service",
      slug: "policy-terms",
      body: "",
      kind: "terms",
    });
    assert.ok(terms.pageId);
    assert.deepEqual(
      await listStorePolicyPages(ctx.db, kickflip, "es", [...kinds]),
      [
        {
          kind: "terms",
          title: "Terms of service",
          slug: "policy-terms",
          locale: "en",
        },
        {
          kind: "privacy",
          title: "Política de privacidad",
          slug: "politica-privacidad",
          locale: "es",
        },
      ],
    );
    assert.deepEqual(
      await listStorePolicyPages(ctx.db, kickflip, "en", []),
      [],
    );
  });
});
