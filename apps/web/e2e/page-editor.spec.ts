import { expect, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";
import { savePage } from "@skateshop/db/navigation";
import path from "node:path";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "page-editor-e2e";

const body = [
  "<h2>Shipping</h2>",
  "<h3>Rates</h3>",
  "<p>Ships in <strong>two</strong> <em>working</em> days with <code>UPS</code>.<br />Tracking follows.</p>",
  '<p><a href="/pages/returns">Returns</a> and <a href="https://example.com/track" target="_blank" rel="noopener noreferrer">tracking</a>.</p>',
  "<ul><li>Decks</li><li>Wheels<ul><li>52 mm</li></ul></li></ul>",
  "<ol><li>Pack</li><li>Ship</li></ol>",
  "<blockquote><p>Fast and careful.</p></blockquote>",
  "<hr />",
  "<table><thead><tr><th>Region</th><th>Rate</th></tr></thead><tbody><tr><td>United States</td><td>$8</td></tr></tbody></table>",
].join("");

async function readBody(pageId: string) {
  const db = createDb(getDatabaseUrl());
  try {
    const result = await db.$client.query<{ body: string }>(
      "select body from skateshop.store_page_translations where page_id = $1 and locale = 'en'",
      [pageId],
    );
    return result.rows[0]?.body ?? null;
  } finally {
    await db.$client.end();
  }
}

test.afterAll(async () => {
  await removeStore(slug);
});

test("an owner edits a page in the rich text editor without changing what they didn't touch", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const ownerId = await getOwnerId();
  const { storeId } = await createStoreWithProduct(slug, ownerId, ["en"]);
  const db = createDb(getDatabaseUrl());
  let pageId: string;
  try {
    const saved = await savePage(db, storeId, null, {
      locale: "en",
      title: "Shipping",
      slug: "shipping",
      body,
    });
    if (!saved.pageId) throw new Error("Could not create the page.");
    pageId = saved.pageId;
  } finally {
    await db.$client.end();
  }

  await signInAsOwner(page, ownerId);
  await page.goto(
    getPlatformUrl(`/dashboard/${slug}/storefront/pages/${pageId}`),
  );

  const content = page.getByRole("textbox", { name: "Content" });
  await expect(content).toBeVisible();
  await expect(content.getByRole("table")).toBeVisible();
  const toolbar = page.getByRole("toolbar", { name: "Formatting" }).first();
  await expect(toolbar.getByRole("button", { name: "Underline" })).toHaveCount(
    0,
  );

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/saved/i).first()).toBeVisible();
  expect(await readBody(pageId)).toBe(body);

  await content.getByText("Tracking follows.").click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Typed then undone.");
  await expect(content.getByText("Typed then undone.")).toBeVisible();
  const undo = toolbar.getByRole("button", { name: "Undo" });
  const firstParagraph = content.locator("p").first();
  await expect
    .poll(async () => {
      const html = await firstParagraph.innerHTML();
      if (!html.includes("<br")) await undo.click();
      return html;
    })
    .toContain("<br");
  await expect(content.getByText("Typed then undone.")).toHaveCount(0);

  await content.getByText("Decks").dblclick();
  await toolbar.getByRole("button", { name: "Link" }).click();
  const linkUrl = page.getByRole("textbox", { name: "Link URL" });
  for (const rejected of ["http://insecure.example.com", "pages/returns"]) {
    await linkUrl.fill(rejected);
    await linkUrl.press("Enter");
    await expect(linkUrl).toHaveAttribute("aria-invalid", "true");
  }
  await page.keyboard.press("Escape");
  await expect(content.getByRole("link", { name: "Decks" })).toHaveCount(0);

  await content.getByText("Fast and careful.").click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/image");
  await page.getByRole("option", { name: "Image" }).click();

  const dialog = page.getByRole("dialog", { name: "Add an image" });
  await expect(dialog).toBeVisible();
  await dialog
    .locator('input[type="file"]')
    .setInputFiles(
      path.join(
        import.meta.dirname,
        "../public/images/seed/rayo/desert-deck-2.webp",
      ),
    );
  const insert = dialog.getByRole("button", { name: "Insert image" });
  await expect(insert).toBeEnabled({ timeout: 60_000 });
  await insert.click();
  await expect(dialog.getByText(/Describe the image/)).toBeVisible();
  const altText = dialog.getByRole("textbox", { name: "Alt text" });
  await altText.fill("A desert deck");
  await altText.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(
    content.getByRole("img", { name: "A desert deck" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Save", exact: true }).click();
  const imagePattern =
    /<img src="https:\/\/[a-z0-9]+\.ufs\.sh\/f\/[^"]+" alt="A desert deck"(?: width="\d+" height="\d+")? \/>/;
  await expect
    .poll(async () => imagePattern.test((await readBody(pageId)) ?? ""), {
      timeout: 15_000,
    })
    .toBe(true);
  const saved = (await readBody(pageId)) ?? "";
  expect(saved.replace(imagePattern, "")).toBe(body);
  expect(saved).toContain("</blockquote><img ");

  await page.goto(getPlatformUrl(`/s/${slug}/pages/shipping`));
  await expect(page.getByRole("img", { name: "A desert deck" })).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
});
