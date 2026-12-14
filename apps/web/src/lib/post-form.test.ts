import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  getPostState,
  parsePostForm,
  postTranslationField,
  splitPostTags,
} from "./post-form.ts";

const imageOrigin = "https://abc123.ufs.sh";

function form(values: Record<string, string>) {
  const formData = new FormData();
  for (const [name, value] of Object.entries(values)) {
    formData.set(name, value);
  }
  return formData;
}

const base = {
  title: "Summer hours",
  slug: "summer-hours",
  excerpt: "Open late in August.",
  body: "<p>Open until nine.</p>",
  status: "draft",
};

function field(name: Parameters<typeof postTranslationField>[1]) {
  return postTranslationField("es", name);
}

describe("parsePostForm", () => {
  test("reads a draft with tags and an author", () => {
    const parsed = parsePostForm(
      form({ ...base, tags: " News, Team ,, news ", authorName: " Maya " }),
      { locale: "en" },
    );
    assert.ok(parsed.post);
    assert.equal(parsed.post.status, "draft");
    assert.equal(parsed.post.publishedAt, null);
    assert.equal(parsed.post.authorName, "Maya");
    assert.deepEqual(parsed.post.tags, ["News", "Team", "news"]);
    assert.equal(parsed.post.coverImageAlt, "");
  });

  test("needs a date to publish and reads it as an instant", () => {
    assert.deepEqual(
      parsePostForm(form({ ...base, status: "published" }), { locale: "en" })
        .errors,
      { publishedAt: "Choose when the post goes live." },
    );
    const parsed = parsePostForm(
      form({
        ...base,
        status: "published",
        publishedAt: "2026-12-17T15:30:00.000Z",
      }),
      { locale: "en" },
    );
    assert.equal(
      parsed.post?.publishedAt?.toISOString(),
      "2026-12-17T15:30:00.000Z",
    );
    assert.deepEqual(
      parsePostForm(
        form({ ...base, status: "published", publishedAt: "soon" }),
        { locale: "en" },
      ).errors,
      { publishedAt: "Enter a date and time." },
    );
  });

  test("asks for a cover description when there is a cover", () => {
    const cover = {
      coverImageUrl: `${imageOrigin}/f/cover`,
      coverImageKey: "cover",
      coverImageProof: "proof",
    };
    assert.deepEqual(
      parsePostForm(form({ ...base, ...cover }), { locale: "en" }).errors,
      {
        coverImageAlt: "Describe the cover image for people who can't see it.",
      },
    );
    const parsed = parsePostForm(
      form({ ...base, ...cover, coverImageAlt: "A red cruiser" }),
      { locale: "en" },
    );
    assert.equal(parsed.post?.coverImageAlt, "A red cruiser");
    assert.equal(parsed.post?.coverImageProof, "proof");
    assert.equal(
      parsePostForm(form({ ...base, coverImageAlt: "Left over" }), {
        locale: "en",
      }).post?.coverImageAlt,
      "",
    );
  });

  test("sanitizes the body and checks the slug and lengths", () => {
    const parsed = parsePostForm(
      form({
        ...base,
        body: '<p onclick="x()">Hi<script>alert(1)</script></p>',
      }),
      { locale: "en", imageOrigin },
    );
    assert.equal(parsed.post?.body, "<p>Hi</p>");
    assert.deepEqual(
      parsePostForm(
        form({
          ...base,
          title: "",
          slug: "Bad Slug",
          excerpt: "x".repeat(301),
          authorName: "y".repeat(81),
        }),
        { locale: "en" },
      ).errors,
      {
        title: "Give the post a title.",
        slug: "Use lowercase letters and numbers in any language, joined by single hyphens.",
        excerpt: "Keep the excerpt to 300 characters.",
        authorName: "Keep the author to 80 characters.",
      },
    );
  });

  test("reads translations, falling back to the default slug", () => {
    const parsed = parsePostForm(
      form({
        ...base,
        [field("title")]: "Horario de verano",
        [field("slug")]: "",
        [field("excerpt")]: "Abrimos tarde.",
        [field("body")]: "<p>Hasta las nueve.</p>",
        [field("coverImageAlt")]: "",
        [postTranslationField("ar", "title")]: "",
        [postTranslationField("ar", "body")]: "",
      }),
      { locale: "en", translationLocales: ["es", "ar"] },
    );
    assert.deepEqual(parsed.post?.translations, [
      {
        locale: "es",
        title: "Horario de verano",
        slug: "horario-de-verano",
        excerpt: "Abrimos tarde.",
        body: "<p>Hasta las nueve.</p>",
        coverImageAlt: "",
      },
      {
        locale: "ar",
        title: "",
        slug: "summer-hours",
        excerpt: "",
        body: "",
        coverImageAlt: "",
      },
    ]);

    assert.deepEqual(
      parsePostForm(
        form({ ...base, [field("title")]: "", [field("excerpt")]: "Solo" }),
        { locale: "en", translationLocales: ["es"] },
      ).errors,
      { [field("title")]: "Add a title, or clear this language's post." },
    );
  });
});

describe("splitPostTags", () => {
  test("splits on commas and drops empty tags", () => {
    assert.deepEqual(splitPostTags(" a, b ,,c "), ["a", "b", "c"]);
    assert.deepEqual(splitPostTags(""), []);
  });
});

describe("getPostState", () => {
  const now = new Date("2026-06-01T12:00:00Z");

  test("tells drafts, scheduled and published posts apart", () => {
    assert.equal(
      getPostState({ status: "draft", publishedAt: now }, now),
      "draft",
    );
    assert.equal(
      getPostState({ status: "published", publishedAt: null }, now),
      "draft",
    );
    assert.equal(
      getPostState(
        { status: "published", publishedAt: new Date("2026-06-02T00:00:00Z") },
        now,
      ),
      "scheduled",
    );
    assert.equal(
      getPostState({ status: "published", publishedAt: now }, now),
      "published",
    );
  });
});
