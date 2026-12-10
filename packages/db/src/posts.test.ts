import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import {
  deletePost,
  getNextPostPublishAt,
  getOwnerPost,
  getStorefrontPost,
  isPostLive,
  listOwnerPosts,
  listStorefrontPosts,
  normalizePostTags,
  type PostInput,
  savePost,
} from "./posts.ts";
import { storePosts } from "./schema/index.ts";
import { getStoreBySlug } from "./storefront.ts";
import { createTestDb } from "./testing.ts";

function postInput(overrides: Partial<PostInput> = {}): PostInput {
  return {
    locale: "en",
    title: "Summer hours",
    slug: "summer-hours",
    excerpt: "Open late through August.",
    body: "<p>Open until nine on weekdays.</p>",
    coverImageAlt: "",
    status: "draft",
    publishedAt: null,
    coverImageUrl: null,
    coverImageKey: null,
    authorName: null,
    tags: [],
    ...overrides,
  };
}

describe("normalizePostTags", () => {
  test("lowercases, joins words with hyphens and drops duplicates", () => {
    assert.deepEqual(
      normalizePostTags([
        " New Drops ",
        "new-drops",
        "Team",
        "",
        "  ",
        "Ñandú!",
      ]),
      ["new-drops", "team", "ñandú"],
    );
  });

  test("keeps at most ten tags of forty characters", () => {
    const tags = normalizePostTags(
      Array.from({ length: 12 }, (_, index) => `tag ${index}`),
    );
    assert.equal(tags.length, 10);
    assert.equal(normalizePostTags(["a".repeat(60)])[0]?.length, 40);
    assert.deepEqual(normalizePostTags([`${"a".repeat(39)} b`]), [
      "a".repeat(39),
    ]);
  });
});

describe("isPostLive", () => {
  const now = new Date("2026-06-01T12:00:00Z");

  test("is live once published and its time has come", () => {
    assert.equal(
      isPostLive({ status: "published", publishedAt: now }, now),
      true,
    );
    assert.equal(
      isPostLive(
        {
          status: "published",
          publishedAt: new Date("2026-06-01T12:00:01Z"),
        },
        now,
      ),
      false,
    );
    assert.equal(isPostLive({ status: "draft", publishedAt: now }, now), false);
  });
});

describe("store posts", () => {
  let ctx: Awaited<ReturnType<typeof createTestDb>>;

  before(async () => {
    ctx = await createTestDb();
  });

  after(async () => {
    await ctx.client.close();
  });

  test("lists drafts and scheduled posts first, then the newest published", async () => {
    const kickflip = await getStoreBySlug(ctx.db, "kickflip");
    assert.ok(kickflip);
    const day = 86_400_000;
    const now = Date.now();
    const saved = [];
    for (const [slug, status, offset] of [
      ["older", "published", -2 * day],
      ["draft", "draft", null],
      ["scheduled", "published", day],
      ["newer", "published", -day],
    ] as const) {
      saved.push(
        await savePost(
          ctx.db,
          kickflip.id,
          null,
          postInput({
            slug,
            title: slug,
            status,
            publishedAt: offset === null ? null : new Date(now + offset),
          }),
        ),
      );
    }

    const posts = await listOwnerPosts(ctx.db, kickflip.id, "en");
    assert.deepEqual(
      posts.map((post) => post.slug),
      ["draft", "scheduled", "newer", "older"],
    );
    assert.deepEqual(
      posts.map((post) => isPostLive(post, new Date(now))),
      [false, false, true, true],
    );
    for (const result of saved) {
      assert.ok(result.postId);
      await deletePost(ctx.db, kickflip.id, result.postId);
    }
  });

  test("creates, translates, updates and deletes a post", async () => {
    const kickflip = await getStoreBySlug(ctx.db, "kickflip");
    assert.ok(kickflip);
    const publishedAt = new Date("2026-07-01T15:00:00Z");

    const created = await savePost(
      ctx.db,
      kickflip.id,
      null,
      postInput({
        status: "published",
        publishedAt,
        coverImageUrl: "/images/seed/kickflip/classic-deck-1.webp",
        coverImageKey: "ignored-for-public-images",
        coverImageAlt: "A deck",
        authorName: "  Maya  ",
        tags: ["Summer", "news"],
        translations: [
          {
            locale: "es",
            title: "Horario de verano",
            slug: "horario-de-verano",
            excerpt: "Abrimos tarde en agosto.",
            body: "<p>Abierto hasta las nueve.</p>",
            coverImageAlt: "Una tabla",
          },
        ],
      }),
    );
    assert.ok(created.postId);

    const loaded = await getOwnerPost(
      ctx.db,
      kickflip.id,
      created.postId,
      "en",
    );
    assert.equal(loaded?.title, "Summer hours");
    assert.equal(loaded?.status, "published");
    assert.equal(loaded?.publishedAt?.toISOString(), publishedAt.toISOString());
    assert.equal(loaded?.authorName, "Maya");
    assert.deepEqual(loaded?.tags, ["summer", "news"]);
    assert.equal(loaded?.coverImageAlt, "A deck");
    assert.deepEqual(
      loaded?.translations.map((item) => item.slug),
      ["horario-de-verano"],
    );

    const updated = await savePost(
      ctx.db,
      kickflip.id,
      created.postId,
      postInput({
        title: "Summer hours, extended",
        coverImageUrl: null,
        coverImageKey: "stale",
        translations: [
          {
            locale: "es",
            title: "",
            slug: "",
            excerpt: "",
            body: "",
            coverImageAlt: "",
          },
        ],
      }),
    );
    assert.equal(updated.postId, created.postId);
    const reloaded = await getOwnerPost(
      ctx.db,
      kickflip.id,
      created.postId,
      "en",
    );
    assert.equal(reloaded?.title, "Summer hours, extended");
    assert.equal(reloaded?.status, "draft");
    assert.equal(reloaded?.coverImageUrl, null);
    assert.equal(reloaded?.coverImageKey, null);
    assert.deepEqual(reloaded?.translations, []);

    assert.equal(await deletePost(ctx.db, kickflip.id, created.postId), true);
    assert.equal(
      await getOwnerPost(ctx.db, kickflip.id, created.postId, "en"),
      undefined,
    );
  });

  test("refuses a slug another post uses in any language", async () => {
    const kickflip = await getStoreBySlug(ctx.db, "kickflip");
    assert.ok(kickflip);
    const existing = await savePost(
      ctx.db,
      kickflip.id,
      null,
      postInput({
        slug: "meet-the-team",
        translations: [
          {
            locale: "es",
            title: "Conoce al equipo",
            slug: "conoce-al-equipo",
            excerpt: "",
            body: "",
            coverImageAlt: "",
          },
        ],
      }),
    );
    assert.ok(existing.postId);

    assert.deepEqual(
      await savePost(
        ctx.db,
        kickflip.id,
        null,
        postInput({ slug: "meet-the-team" }),
      ),
      { error: "slug-taken" },
    );
    assert.deepEqual(
      await savePost(
        ctx.db,
        kickflip.id,
        null,
        postInput({
          slug: "a-fresh-post",
          translations: [
            {
              locale: "es",
              title: "Repetido",
              slug: "conoce-al-equipo",
              excerpt: "",
              body: "",
              coverImageAlt: "",
            },
          ],
        }),
      ),
      { error: "slug-taken", locale: "es" },
    );
    assert.deepEqual(
      await savePost(
        ctx.db,
        kickflip.id,
        null,
        postInput({ slug: "conoce-al-equipo" }),
      ),
      { error: "slug-taken" },
    );
    assert.equal(
      (await listOwnerPosts(ctx.db, kickflip.id, "en")).some(
        (post) => post.slug === "a-fresh-post",
      ),
      false,
    );
  });

  test("keeps posts inside their own store", async () => {
    const kickflip = await getStoreBySlug(ctx.db, "kickflip");
    const rayo = await getStoreBySlug(ctx.db, "rayo");
    assert.ok(kickflip);
    assert.ok(rayo);
    const created = await savePost(
      ctx.db,
      kickflip.id,
      null,
      postInput({ slug: "kickflip-only" }),
    );
    assert.ok(created.postId);
    const kickflipPost = { id: created.postId };

    assert.equal(
      await getOwnerPost(ctx.db, rayo.id, kickflipPost.id, "en"),
      undefined,
    );
    assert.deepEqual(
      await savePost(
        ctx.db,
        rayo.id,
        kickflipPost.id,
        postInput({ slug: "taken-over" }),
      ),
      { error: "not-found" },
    );
    assert.equal(await deletePost(ctx.db, rayo.id, kickflipPost.id), false);
    const sameSlugElsewhere = await savePost(
      ctx.db,
      rayo.id,
      null,
      postInput({ slug: "kickflip-only" }),
    );
    assert.ok(sameSlugElsewhere.postId);
    assert.deepEqual(
      (await listOwnerPosts(ctx.db, rayo.id, "en")).map((post) => post.id),
      [sameSlugElsewhere.postId],
    );
    const kickflipIds = (await listOwnerPosts(ctx.db, kickflip.id, "en")).map(
      (post) => post.id,
    );
    assert.ok(kickflipIds.includes(kickflipPost.id));
    assert.ok(!kickflipIds.includes(sameSlugElsewhere.postId));
  });

  test("refuses a published post without a date and a cover from elsewhere", async () => {
    const kickflip = await getStoreBySlug(ctx.db, "kickflip");
    assert.ok(kickflip);

    assert.deepEqual(
      await savePost(
        ctx.db,
        kickflip.id,
        null,
        postInput({ slug: "no-date", status: "published" }),
      ),
      { error: "missing-date" },
    );
    assert.deepEqual(
      await savePost(
        ctx.db,
        kickflip.id,
        null,
        postInput({
          slug: "hotlinked",
          coverImageUrl: "https://example.com/cover.jpg",
        }),
      ),
      { error: "invalid-cover" },
    );
    await assert.rejects(
      ctx.db.insert(storePosts).values({
        storeId: kickflip.id,
        status: "published",
        publishedAt: null,
      }),
    );
  });
});

describe("storefront posts", () => {
  let ctx: Awaited<ReturnType<typeof createTestDb>>;

  before(async () => {
    ctx = await createTestDb();
  });

  after(async () => {
    await ctx.client.close();
  });

  test("shows only live posts, newest first, until a scheduled one's time comes", async () => {
    const kickflip = await getStoreBySlug(ctx.db, "kickflip");
    assert.ok(kickflip);
    const now = new Date("2026-06-01T12:00:00Z");
    const hour = 3_600_000;
    for (const [slug, status, offset] of [
      ["older", "published", -2 * hour],
      ["draft", "draft", null],
      ["soon", "published", hour],
      ["later", "published", 3 * hour],
      ["newer", "published", -hour],
    ] as const) {
      await savePost(
        ctx.db,
        kickflip.id,
        null,
        postInput({
          slug,
          title: slug,
          status,
          publishedAt:
            offset === null ? null : new Date(now.getTime() + offset),
        }),
      );
    }

    const live = await listStorefrontPosts(ctx.db, kickflip, "en", now);
    assert.deepEqual(
      live.map((post) => post.slug),
      ["newer", "older"],
    );
    assert.equal(
      (await getNextPostPublishAt(ctx.db, kickflip.id, now))?.toISOString(),
      new Date(now.getTime() + hour).toISOString(),
    );
    assert.equal(
      await getStorefrontPost(ctx.db, kickflip, "en", "soon", now),
      undefined,
    );
    assert.equal(
      (
        await getNextPostPublishAt(ctx.db, kickflip.id, now, "later")
      )?.toISOString(),
      new Date(now.getTime() + 3 * hour).toISOString(),
    );
    assert.equal(
      await getNextPostPublishAt(ctx.db, kickflip.id, now, "newer"),
      null,
    );
    assert.equal(
      await getStorefrontPost(ctx.db, kickflip, "en", "draft", now),
      undefined,
    );

    const afterSoon = new Date(now.getTime() + hour);
    assert.deepEqual(
      (await listStorefrontPosts(ctx.db, kickflip, "en", afterSoon)).map(
        (post) => post.slug,
      ),
      ["soon", "newer", "older"],
    );
    assert.equal(
      (await getStorefrontPost(ctx.db, kickflip, "en", "soon", afterSoon))
        ?.title,
      "soon",
    );
    assert.equal(
      (
        await getNextPostPublishAt(ctx.db, kickflip.id, afterSoon)
      )?.toISOString(),
      new Date(now.getTime() + 3 * hour).toISOString(),
    );
    assert.equal(
      await getNextPostPublishAt(
        ctx.db,
        kickflip.id,
        new Date(now.getTime() + 3 * hour),
      ),
      null,
    );
  });

  test("falls back to the default locale and finds a post by any of its slugs", async () => {
    const kickflip = await getStoreBySlug(ctx.db, "kickflip");
    assert.ok(kickflip);
    assert.ok(kickflip.locales.includes("es"));
    const now = new Date("2026-06-01T12:00:00Z");
    await savePost(
      ctx.db,
      kickflip.id,
      null,
      postInput({
        slug: "summer-hours",
        status: "published",
        publishedAt: new Date(now.getTime() - 60_000),
        coverImageAlt: "A deck",
        translations: [
          {
            locale: "es",
            title: "Horario de verano",
            slug: "horario-de-verano",
            excerpt: "",
            body: "",
            coverImageAlt: "",
          },
        ],
      }),
    );
    await savePost(
      ctx.db,
      kickflip.id,
      null,
      postInput({
        title: "English only",
        slug: "english-only",
        status: "published",
        publishedAt: new Date(now.getTime() - 120_000),
      }),
    );

    const spanish = await getStorefrontPost(
      ctx.db,
      kickflip,
      "es",
      "summer-hours",
      now,
    );
    assert.equal(spanish?.title, "Horario de verano");
    assert.equal(spanish?.slug, "horario-de-verano");
    assert.equal(spanish?.locale, "es");
    assert.equal(spanish?.excerpt, "Open late through August.");
    assert.equal(spanish?.body, "<p>Open until nine on weekdays.</p>");
    assert.equal(spanish?.bodyLocale, "en");
    assert.equal(spanish?.coverImageAlt, "A deck");
    assert.deepEqual(spanish?.slugs, {
      en: "summer-hours",
      es: "horario-de-verano",
    });

    const list = await listStorefrontPosts(ctx.db, kickflip, "es", now);
    const englishOnly = list.find((post) => post.id !== spanish?.id);
    assert.equal(englishOnly?.title, "English only");
    assert.equal(englishOnly?.locale, "en");
    assert.equal(englishOnly?.slugs.es, "english-only");
  });

  test("keeps another store's posts off a storefront", async () => {
    const kickflip = await getStoreBySlug(ctx.db, "kickflip");
    const rayo = await getStoreBySlug(ctx.db, "rayo");
    assert.ok(kickflip);
    assert.ok(rayo);
    const now = new Date("2026-06-01T12:00:00Z");
    await savePost(
      ctx.db,
      kickflip.id,
      null,
      postInput({
        slug: "kickflip-news",
        status: "published",
        publishedAt: new Date(now.getTime() - 60_000),
      }),
    );
    await savePost(
      ctx.db,
      kickflip.id,
      null,
      postInput({
        slug: "kickflip-upcoming",
        status: "published",
        publishedAt: new Date(now.getTime() + 60_000),
      }),
    );

    assert.equal(
      await getStorefrontPost(ctx.db, rayo, "en", "kickflip-news", now),
      undefined,
    );
    assert.equal(
      (await listStorefrontPosts(ctx.db, rayo, "en", now)).some(
        (post) => post.slug === "kickflip-news",
      ),
      false,
    );
    assert.equal(await getNextPostPublishAt(ctx.db, rayo.id, now), null);
  });
});
