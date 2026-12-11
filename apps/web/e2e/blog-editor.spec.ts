import { expect, type Page, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";
import { type PostInput, savePost } from "@skateshop/db/posts";
import path from "node:path";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "blog-editor-e2e";
const indexSlug = "blog-index-e2e";

interface PostRow {
  status: string;
  published_at: Date | null;
  tags: string[];
  author_name: string | null;
  cover_image_url: string | null;
  locales: string[];
}

async function readPost(storeId: string) {
  const db = createDb(getDatabaseUrl());
  try {
    const result = await db.$client.query<PostRow>(
      `select p.status, p.published_at, p.tags, p.author_name, p.cover_image_url,
        array_agg(t.locale order by t.locale) as locales
      from skateshop.store_posts p
      join skateshop.store_post_translations t on t.post_id = p.id
      where p.store_id = $1
      group by p.id`,
      [storeId],
    );
    return result.rows;
  } finally {
    await db.$client.end();
  }
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

async function setPublishOn(page: Page, date: Date) {
  const trigger = page.getByRole("button", { name: /^Publish on/ });
  await trigger.click();
  const calendar = page.getByRole("dialog", { name: "Choose date" });
  const day = calendar.getByRole("gridcell", {
    name: date.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }),
    exact: true,
  });
  const shown = new Date(
    (await calendar.getByRole("heading").textContent()) ?? "",
  );
  const monthsAway =
    (date.getFullYear() - shown.getFullYear()) * 12 +
    date.getMonth() -
    shown.getMonth();
  const step = calendar.getByRole("button", {
    name: monthsAway < 0 ? "Previous month" : "Next month",
  });
  for (let index = 0; index < Math.abs(monthsAway); index++) {
    await step.click();
  }
  await day.click();
  await expect(trigger).toBeFocused();

  const hours = date.getHours();
  await page
    .getByRole("group", { name: "Publish time" })
    .getByRole("spinbutton", { name: "hour" })
    .click();
  await page.keyboard.type(
    `${pad(hours % 12 || 12)}${pad(date.getMinutes())}${hours < 12 ? "A" : "P"}`,
  );
}

async function save(page: Page) {
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").first()).toHaveText("Saved");
}

test.afterAll(async () => {
  await removeStore(slug);
  await removeStore(indexSlug);
});

test("an owner writes, schedules, publishes, translates and deletes a post", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const ownerId = await getOwnerId();
  const { storeId } = await createStoreWithProduct(slug, ownerId, ["en", "es"]);

  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}/storefront/blog`));
  await expect(
    page.getByRole("heading", { name: "Write your first post" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "New post" }).last().click();

  await page
    .getByRole("textbox", { name: "Title", exact: true })
    .fill("Summer hours");
  await expect(
    page.getByRole("textbox", { name: "URL", exact: true }),
  ).toHaveValue("summer-hours");
  await page
    .getByRole("textbox", { name: "Excerpt", exact: true })
    .fill("Open late through August.");
  await page
    .getByRole("textbox", { name: "Content", exact: true })
    .first()
    .click();
  await page.keyboard.type("We stay open until nine on weekdays.");

  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles(
      path.join(
        import.meta.dirname,
        "../public/images/seed/kickflip/cruiser-complete-22-1.webp",
      ),
    );
  const coverAlt = page.getByRole("textbox", {
    name: "Cover image description",
    exact: true,
  });
  await expect(coverAlt).toBeVisible({ timeout: 60_000 });

  await page.getByRole("textbox", { name: "Author" }).fill("Maya Ortiz");
  await page.getByRole("textbox", { name: "Tags" }).fill("News, Summer Hours");
  await expect(page.getByText("Saved as news, summer-hours.")).toBeVisible();

  await page.getByRole("combobox", { name: "Status" }).click();
  await page.getByRole("option", { name: "Published" }).click();
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await setPublishOn(page, tomorrow);
  await expect(page.getByText(/^Goes live on /)).toBeVisible();

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(coverAlt).toBeFocused();
  await expect(
    page.getByText("Describe the cover image for people who can't see it."),
  ).toBeVisible();
  await coverAlt.fill("A red cruiser on a crosswalk");

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForURL(/\/storefront\/blog\/[0-9a-f-]{36}$/);
  await page.reload();
  await expect(
    page.getByRole("textbox", { name: "Content", exact: true }).first(),
  ).toBeVisible();
  const list = page.getByRole("complementary", { name: "Posts" });
  await expect(list.getByRole("link", { name: /Summer hours/ })).toContainText(
    "Scheduled",
  );
  let [row] = await readPost(storeId);
  expect(row?.status).toBe("published");
  expect(row?.published_at?.getTime()).toBeGreaterThan(Date.now());
  expect(row?.tags).toEqual(["news", "summer-hours"]);
  expect(row?.author_name).toBe("Maya Ortiz");
  expect(row?.cover_image_url).toMatch(/^https:\/\/[a-z0-9]+\.ufs\.sh\/f\//);

  await setPublishOn(page, new Date(Date.now() - 60_000));
  await expect(page.getByText(/^Live since /)).toBeVisible();
  await save(page);
  await expect(list.getByRole("link", { name: /Summer hours/ })).toContainText(
    "Published",
  );
  await expect(page.getByRole("link", { name: "View post" })).toHaveAttribute(
    "href",
    /\/blog\/summer-hours$/,
  );

  await page.getByRole("tab", { name: /Spanish/ }).click();
  await page
    .getByRole("textbox", { name: "Title in Spanish" })
    .fill("Horario de verano");
  await expect(
    page.getByRole("textbox", { name: "URL in Spanish" }),
  ).toHaveValue("horario-de-verano");
  await save(page);
  [row] = await readPost(storeId);
  expect(row?.locales).toEqual(["en", "es"]);

  await page.getByRole("combobox", { name: "Status" }).click();
  await page.getByRole("option", { name: "Draft" }).click();
  await save(page);
  await expect(list.getByRole("link", { name: /Summer hours/ })).toContainText(
    "Draft",
  );
  [row] = await readPost(storeId);
  expect(row?.status).toBe("draft");
  expect(row?.published_at).toBeNull();

  await page.getByRole("button", { name: "Delete post" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await page.waitForURL(/\/storefront\/blog$/);
  await expect(
    page.getByRole("heading", { name: "Write your first post" }),
  ).toBeVisible();
  expect(await readPost(storeId)).toEqual([]);
});

function seededPost(slug: string, publishedAt: Date): PostInput {
  return {
    locale: "en",
    title: slug,
    slug,
    excerpt: "",
    body: "",
    coverImageAlt: "",
    status: "published",
    publishedAt,
    coverImageUrl: null,
    coverImageKey: null,
    authorName: null,
    tags: [],
  };
}

test("saving the post open on the blog index keeps it open after it moves down the list", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const ownerId = await getOwnerId();
  const { storeId } = await createStoreWithProduct(indexSlug, ownerId, ["en"]);
  const db = createDb(getDatabaseUrl());
  let scheduledId: string;
  try {
    await savePost(
      db,
      storeId,
      null,
      seededPost("older", new Date(Date.now() - 86_400_000)),
    );
    const scheduled = await savePost(
      db,
      storeId,
      null,
      seededPost("upcoming", new Date(Date.now() + 86_400_000)),
    );
    if (!scheduled.postId) throw new Error("Could not create the post.");
    scheduledId = scheduled.postId;
  } finally {
    await db.$client.end();
  }

  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${indexSlug}/storefront/blog`));
  await expect(
    page.getByRole("heading", { level: 1, name: "upcoming" }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Content", exact: true }).first(),
  ).toBeVisible();

  await setPublishOn(page, new Date(Date.now() - 2 * 86_400_000));
  await expect(page.getByText(/^Live since /)).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();

  await page.waitForURL(new RegExp(`/storefront/blog\\?post=${scheduledId}$`));
  await expect(page.getByRole("status").first()).toHaveText("Saved");
  await expect(
    page.getByRole("heading", { level: 1, name: "upcoming" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "View post" })).toBeVisible();
});
