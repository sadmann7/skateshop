import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import { createStore, getMemberStore } from "./dashboard.ts";
import { products, stores } from "./schema/index.ts";
import {
  buildDefaultStoreSections,
  listOwnerStoreSections,
  listSectionProductOptions,
  listStorefrontHomeSections,
  normalizeSectionLink,
  saveStoreSections,
} from "./sections.ts";
import { listStoreProductsByIds } from "./storefront.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

const kickflip = await getMemberStore(db, "user_test", "kickflip");
const rayo = await getMemberStore(db, "user_test", "rayo");
assert.ok(kickflip && rayo);

describe("normalizeSectionLink", () => {
  test("accepts relative paths and http(s) URLs and rejects unsafe schemes", () => {
    assert.equal(normalizeSectionLink(""), null);
    assert.equal(normalizeSectionLink("   "), null);
    assert.equal(
      normalizeSectionLink("/collections/decks"),
      "/collections/decks",
    );
    assert.equal(
      normalizeSectionLink("https://example.com/sale"),
      "https://example.com/sale",
    );
    assert.equal(normalizeSectionLink("javascript:alert(1)"), undefined);
    assert.equal(normalizeSectionLink("data:text/html,hi"), undefined);
    assert.equal(normalizeSectionLink("//evil.example/phish"), undefined);
    assert.equal(normalizeSectionLink("/\\evil.example"), undefined);
  });
});

describe("store sections", () => {
  test("falls back to legacy cover columns and product grid when no sections exist", async () => {
    const ownerSections = await listOwnerStoreSections(db, kickflip);
    assert.equal(ownerSections.length, 2);
    assert.equal(ownerSections[0]?.kind, "cover");
    assert.equal(ownerSections[1]?.kind, "product_grid");
    assert.equal(
      ownerSections[0]?.translations.en?.heading,
      kickflip.coverHeadline?.en,
    );

    const storefrontSections = await listStorefrontHomeSections(
      db,
      kickflip,
      "es",
    );
    assert.equal(storefrontSections.length, 2);
    assert.equal(storefrontSections[0]?.kind, "cover");
    if (storefrontSections[0]?.kind === "cover") {
      assert.equal(
        storefrontSections[0].heading?.value,
        kickflip.coverHeadline?.es,
      );
      assert.equal(storefrontSections[0].heading?.locale, "es");
    }
  });

  test("new stores start with cover and product grid sections", async () => {
    const created = await createStore(db, {
      ownerId: "user_sections_new",
      name: "Section Starter",
      slug: "section-starter",
      country: "us",
      currency: "usd",
      defaultLocale: "en",
      locales: ["en", "es"],
    });
    assert.equal(created.error, undefined);

    const store = await getMemberStore(
      db,
      "user_sections_new",
      "section-starter",
    );
    assert.ok(store);

    const sections = await listOwnerStoreSections(db, store);
    assert.deepEqual(
      sections.map((section) => section.kind),
      ["cover", "product_grid"],
    );
    assert.notEqual(sections[0]?.id, buildDefaultStoreSections(store)[0]?.id);
  });

  test("saves all section kinds, preserves order, isolates tenants and syncs legacy cover columns", async () => {
    const kickflipProducts = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.storeId, kickflip.id));
    const rayoProducts = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.storeId, rayo.id));
    assert.ok(kickflipProducts.length >= 2 && rayoProducts.length >= 1);

    const firstId = kickflipProducts[0]!.id;
    const secondId = kickflipProducts[1]!.id;
    const foreignId = rayoProducts[0]!.id;

    const saved = await saveStoreSections(db, kickflip.id, [
      {
        id: "new-announcement",
        kind: "announcement_bar",
        isHidden: false,
        settings: { link: "/collections/decks" },
        translations: {
          en: { text: "Free shipping over $75." },
          fr: { text: "Ignored locale" },
        },
      },
      {
        id: "new-cover",
        kind: "cover",
        isHidden: false,
        settings: {
          background: "photo",
          imageUrl: "https://utfs.io/f/cover-one.jpg",
          imageKey: "cover-one",
        },
        translations: {
          en: { heading: "New decks in.", body: "Pressed in Ohio." },
          es: { heading: "Tablas nuevas." },
        },
      },
      {
        id: "new-featured",
        kind: "featured_products",
        isHidden: false,
        settings: { productIds: [secondId, foreignId, firstId, secondId] },
        translations: {
          en: { heading: "New this week" },
        },
      },
      {
        id: "new-iwt",
        kind: "image_with_text",
        isHidden: false,
        settings: {
          imageUrl: "https://utfs.io/f/story-one.jpg",
          imageKey: "story-one",
          layout: "image_right",
          link: "/collections/wheels",
        },
        translations: {
          en: {
            heading: "Pressed in Ohio",
            body: "Seven plies of Canadian maple.",
            buttonLabel: "Shop wheels",
          },
          es: {
            body: "Siete capas de arce canadiense.",
          },
        },
      },
      {
        id: "new-rich",
        kind: "rich_text",
        isHidden: true,
        settings: {},
        translations: {
          en: { heading: "Our story", body: "Hidden for now." },
        },
      },
      {
        id: "new-grid",
        kind: "product_grid",
        isHidden: false,
        settings: {},
        translations: {
          en: { heading: "Everything in the shop" },
        },
      },
    ]);

    assert.ok(saved);
    assert.equal(saved.sections.length, 6);
    assert.equal(saved.removedImageKeys.length, 0);

    const featured = saved.sections[2];
    assert.equal(featured?.kind, "featured_products");
    if (featured?.kind === "featured_products") {
      assert.deepEqual(featured.settings.productIds, [secondId, firstId]);
    }

    assert.equal(saved.sections[0]?.translations.fr, undefined);

    const [updatedStore] = await db
      .select({
        coverImage: stores.coverImage,
        coverImageKey: stores.coverImageKey,
        coverHeadline: stores.coverHeadline,
        coverTagline: stores.coverTagline,
      })
      .from(stores)
      .where(eq(stores.id, kickflip.id));
    assert.equal(updatedStore?.coverImage, "https://utfs.io/f/cover-one.jpg");
    assert.equal(updatedStore?.coverImageKey, "cover-one");
    assert.deepEqual(updatedStore?.coverHeadline, {
      en: "New decks in.",
      es: "Tablas nuevas.",
    });
    assert.deepEqual(updatedStore?.coverTagline, { en: "Pressed in Ohio." });

    const storefrontEs = await listStorefrontHomeSections(db, kickflip, "es");
    assert.deepEqual(
      storefrontEs.map((section) => section.kind),
      [
        "announcement_bar",
        "cover",
        "featured_products",
        "image_with_text",
        "product_grid",
      ],
    );
    const iwt = storefrontEs[3];
    assert.equal(iwt?.kind, "image_with_text");
    if (iwt?.kind === "image_with_text") {
      assert.deepEqual(iwt.heading, { value: "Pressed in Ohio", locale: "en" });
      assert.deepEqual(iwt.body, {
        value: "Siete capas de arce canadiense.",
        locale: "es",
      });
      assert.deepEqual(iwt.buttonLabel, { value: "Shop wheels", locale: "en" });
    }

    const orderedTiles = await listStoreProductsByIds(
      db,
      { ...kickflip, isDemo: true, domain: null },
      "en",
      [secondId, firstId],
    );
    assert.deepEqual(
      orderedTiles.map((tile) => tile.id),
      [secondId, firstId],
    );

    const options = await listSectionProductOptions(db, kickflip);
    assert.ok(options.length > 0);

    const updated = await saveStoreSections(db, kickflip.id, [
      {
        ...saved.sections[1]!,
        kind: "cover",
        settings: { background: "accent", imageUrl: null, imageKey: null },
      },
    ]);
    assert.ok(updated);
    assert.deepEqual(updated.removedImageKeys.sort(), [
      "cover-one",
      "story-one",
    ]);

    const hiddenAll = await saveStoreSections(db, kickflip.id, [
      {
        ...updated.sections[0]!,
        isHidden: true,
      },
    ]);
    assert.ok(hiddenAll);
    const visibleAfterHide = await listStorefrontHomeSections(
      db,
      kickflip,
      "en",
    );
    assert.equal(visibleAfterHide.length, 0);

    await assert.rejects(
      saveStoreSections(db, kickflip.id, []),
      /Keep at least one section/,
    );

    await assert.rejects(
      saveStoreSections(db, kickflip.id, [
        {
          id: "bad-image-host",
          kind: "image_with_text",
          isHidden: false,
          settings: {
            imageUrl: "https://example.com/untrusted.jpg",
            imageKey: null,
            layout: "image_left",
            link: null,
          },
          translations: {},
        },
      ]),
    );
  });
});

describe("latest posts section", () => {
  test("saves a post count and heading and refuses counts past the limit", async () => {
    const saved = await saveStoreSections(db, kickflip.id, [
      {
        id: "latest",
        kind: "latest_posts",
        settings: { count: 4 },
        translations: { en: { heading: "From the blog" } },
      },
    ]);
    assert.ok(saved);
    const [owner] = await listOwnerStoreSections(db, kickflip);
    assert.equal(owner?.kind, "latest_posts");
    if (owner?.kind === "latest_posts") {
      assert.equal(owner.settings.count, 4);
    }

    const [section] = await listStorefrontHomeSections(db, kickflip, "es");
    assert.deepEqual(section, {
      id: owner?.id,
      kind: "latest_posts",
      heading: { value: "From the blog", locale: "en" },
      count: 4,
    });

    await assert.rejects(
      saveStoreSections(db, kickflip.id, [
        { id: "latest", kind: "latest_posts", settings: { count: 7 } },
      ]),
    );
  });
});
