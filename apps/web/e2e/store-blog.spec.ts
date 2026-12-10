import { expect, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";
import { type PostInput, savePost } from "@skateshop/db/posts";
import { saveStoreSections } from "@skateshop/db/sections";

import {
  createStoreWithProduct,
  getHreflangMap,
  getOwnerId,
  removeStore,
} from "./helpers";

const slug = "store-blog-e2e";

test.describe.configure({ mode: "serial" });
const day = 86_400_000;

function post(index: number, overrides: Partial<PostInput> = {}): PostInput {
  return {
    locale: "en",
    title: `Shop note ${index}`,
    slug: `shop-note-${index}`,
    excerpt: `What happened on day ${index}.`,
    body: `<p>Notes from day ${index}.</p>`,
    coverImageAlt: "",
    status: "published",
    publishedAt: new Date(Date.now() - (20 - index) * day),
    coverImageUrl: null,
    coverImageKey: null,
    authorName: "Maya Ortiz",
    tags: index % 4 === 0 ? ["events"] : ["news"],
    ...overrides,
  };
}

test.beforeAll(async () => {
  const { storeId } = await createStoreWithProduct(slug, await getOwnerId(), [
    "en",
    "es",
  ]);
  const db = createDb(getDatabaseUrl());
  try {
    for (let index = 1; index <= 13; index++) {
      const translations =
        index === 13
          ? [
              {
                locale: "es",
                title: "Nota de la tienda 13",
                slug: "nota-13",
                excerpt: "",
                body: "",
                coverImageAlt: "",
              },
            ]
          : [];
      const result = await savePost(
        db,
        storeId,
        null,
        post(index, { translations }),
      );
      if (!result.postId) throw new Error(`Could not save post ${index}.`);
    }
    await savePost(
      db,
      storeId,
      null,
      post(14, {
        title: "Next week's drop",
        slug: "next-weeks-drop",
        publishedAt: new Date(Date.now() + 7 * day),
      }),
    );
    await saveStoreSections(db, storeId, [
      {
        id: "latest",
        kind: "latest_posts",
        settings: { count: 3 },
        translations: { en: { heading: "From the shop floor" } },
      },
    ]);
    await savePost(
      db,
      storeId,
      null,
      post(15, {
        title: "Unfinished draft",
        slug: "unfinished-draft",
        status: "draft",
        publishedAt: null,
      }),
    );
  } finally {
    await db.$client.end();
  }
});

test.afterAll(async () => {
  await removeStore(slug);
});

test("a shopper pages through the blog, filters by tag and reads a post", async ({
  page,
}) => {
  await page.goto(`/s/${slug}/blog`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Blog");
  const titles = page.getByRole("main").getByRole("heading", { level: 2 });
  await expect(titles).toHaveCount(12);
  await expect(titles.first()).toHaveText("Shop note 13");
  await expect(titles.last()).toHaveText("Shop note 2");
  await expect(page.getByText("Next week's drop")).toHaveCount(0);
  await expect(page.getByText("Unfinished draft")).toHaveCount(0);

  const pages = page.getByRole("navigation", { name: "Pages" });
  await expect(pages).toContainText("Page 1 of 2");
  await pages.getByRole("link", { name: "Older posts" }).click();
  await expect(page).toHaveURL(new RegExp(`/s/${slug}/blog\\?page=2$`));
  await expect(titles).toHaveText(["Shop note 1"]);
  await pages.getByRole("link", { name: "Newer posts" }).click();
  await expect(page).toHaveURL(new RegExp(`/s/${slug}/blog$`));

  const tags = page.getByRole("navigation", { name: "Tags" });
  await tags.getByRole("link", { name: "events" }).click();
  await expect(page).toHaveURL(new RegExp(`/s/${slug}/blog\\?tag=events$`));
  await expect(
    page.getByRole("heading", { level: 1, name: "Posts tagged “events”" }),
  ).toBeVisible();
  await expect(tags.getByRole("link", { name: "events" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(titles).toHaveText([
    "Shop note 12",
    "Shop note 8",
    "Shop note 4",
  ]);

  await page.getByRole("link", { name: "Shop note 8" }).click();
  await expect(page).toHaveURL(new RegExp(`/s/${slug}/blog/shop-note-8$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Shop note 8",
  );
  await expect(page.getByText("Notes from day 8.")).toBeVisible();
  await expect(
    page.getByText("By Maya Ortiz").filter({ visible: true }),
  ).toBeVisible();
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
    "content",
    "article",
  );
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    /\/meta\/post\/shop-note-8\/og$/,
  );
  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Blog" })
    .click();
  await expect(page).toHaveURL(new RegExp(`/s/${slug}/blog$`));
});

test("a post links its translation and scheduled posts stay hidden", async ({
  page,
  request,
}) => {
  await page.goto(`/s/${slug}/es/blog/shop-note-13`);
  await expect(page).toHaveURL(new RegExp(`/s/${slug}/es/blog/nota-13$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Nota de la tienda 13",
  );
  const hreflang = await getHreflangMap(page);
  expect(hreflang.en).toMatch(/\/blog\/shop-note-13$/);
  expect(hreflang.es).toMatch(/\/es\/blog\/nota-13$/);

  const scheduled = await request.get(`/s/${slug}/blog/next-weeks-drop`);
  expect(scheduled.status()).toBe(404);
  const draft = await request.get(`/s/${slug}/blog/unfinished-draft`);
  expect(draft.status()).toBe(404);

  const ogImage = await request.get(`/s/${slug}/meta/post/shop-note-8/og`);
  expect(ogImage.status()).toBe(200);
  expect(ogImage.headers()["content-type"]).toBe("image/png");

  const sitemap = await (await request.get(`/s/${slug}/sitemap.xml`)).text();
  const loc = (path: string) =>
    new RegExp(`//${slug}\\.localhost:\\d+${path}</loc>`);
  expect(sitemap).toMatch(loc("/blog"));
  expect(sitemap).toMatch(loc("/blog/shop-note-1"));
  expect(sitemap).toMatch(loc("/es/blog/nota-13"));
  expect(sitemap).not.toContain("next-weeks-drop");
  expect(sitemap).not.toContain("unfinished-draft");
});

test("the home page shows the latest posts and the blog has a feed per language", async ({
  page,
  request,
}) => {
  await page.goto(`/s/${slug}`);
  const latest = page.getByRole("region", { name: "From the shop floor" });
  await expect(latest.getByRole("heading", { level: 2 })).toHaveText(
    "From the shop floor",
  );
  await expect(latest.getByRole("heading", { level: 3 })).toHaveText([
    "Shop note 13",
    "Shop note 12",
    "Shop note 11",
  ]);
  await latest.getByRole("link", { name: "View all posts" }).click();
  await expect(page).toHaveURL(new RegExp(`/s/${slug}/blog$`));
  await expect(
    page.locator('link[rel="alternate"][type="application/rss+xml"]'),
  ).toHaveAttribute("href", /\/blog\/rss\.xml$/);

  const feed = await request.get(`/s/${slug}/blog/rss.xml`);
  expect(feed.status()).toBe(200);
  expect(feed.headers()["content-type"]).toContain("application/rss+xml");
  const xml = await feed.text();
  expect(xml).toContain("<title>Translation Test blog</title>");
  expect([...xml.matchAll(/<item>/g)]).toHaveLength(13);
  expect(xml.indexOf("Shop note 13")).toBeLessThan(xml.indexOf("Shop note 12"));
  expect(xml).toMatch(/<link>[^<]*\/blog\/shop-note-13<\/link>/);
  expect(xml).toContain("<dc:creator>Maya Ortiz</dc:creator>");
  expect(xml).not.toContain("Next week's drop");
  expect(xml).not.toContain("Unfinished draft");

  const spanish = await (
    await request.get(`/s/${slug}/es/blog/rss.xml`)
  ).text();
  expect(spanish).toContain("<title>Blog de Translation Test</title>");
  expect(spanish).toContain("<language>es</language>");
  expect(spanish).toContain("<title>Nota de la tienda 13</title>");
  expect(spanish).toMatch(/<link>[^<]*\/es\/blog\/nota-13<\/link>/);
});
