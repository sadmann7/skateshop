import { expect, type Page, test } from "@playwright/test";

import { getPlatformUrl } from "./helpers";

const storeUrl = getPlatformUrl("/s/kickflip");

function suggestion(name: string) {
  return {
    id: name,
    name,
    textLanguage: {},
    href: "/s/kickflip",
    price: "$10.00",
    hasMultiplePrices: false,
    imageUrl: null,
  };
}

async function mockSuggestions(page: Page, delays: Record<string, number>) {
  const queries: string[] = [];
  await page.route("**/meta/search?*", async (route) => {
    const query = new URL(route.request().url()).searchParams.get("q") ?? "";
    queries.push(query);
    await new Promise((resolve) => setTimeout(resolve, delays[query] ?? 0));
    await route
      .fulfill({ json: query ? [suggestion(`${query} result`)] : [] })
      .catch(() => {});
  });
  return queries;
}

async function openSearch(page: Page) {
  await page.goto(storeUrl);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Search" });
  await expect(dialog.getByRole("combobox")).toBeFocused();
  await page.evaluate(() => {
    const times: Record<string, number> = {};
    Object.assign(window, { searchTimes: times });
    document.addEventListener("input", () => {
      times.input = performance.now();
    });
    new MutationObserver(() => {
      const shown =
        document.querySelector('[data-slot="search-skeleton"]') !== null;
      if (shown && (times.shown === undefined || times.hidden !== undefined)) {
        times.showCount = (times.showCount ?? 0) + 1;
        times.shown ??= performance.now();
        delete times.hidden;
      }
      if (!shown && times.shown !== undefined && times.hidden === undefined) {
        times.hidden = performance.now();
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
  return dialog;
}

function searchTimes(page: Page) {
  return page.evaluate(
    () =>
      (window as unknown as { searchTimes: Record<string, number> })
        .searchTimes,
  );
}

test("a slow first search shows skeletons after a pause and announces it", async ({
  page,
}) => {
  await mockSuggestions(page, { deck: 1500 });
  const dialog = await openSearch(page);

  await page.keyboard.type("deck");
  const skeletons = dialog.locator('[data-slot="search-skeleton"]');
  await expect(skeletons).toHaveCount(3);
  await expect(dialog.getByRole("listbox")).toHaveAttribute(
    "aria-busy",
    "true",
  );
  await expect(dialog.getByText("Loading results")).toBeAttached();

  await expect(
    dialog.getByRole("option", { name: "deck result" }),
  ).toBeVisible();
  await expect(skeletons).toHaveCount(0);
  await expect(dialog.getByText("1 result")).toBeAttached();

  const times = await searchTimes(page);
  expect(times.shown! - times.input!).toBeGreaterThanOrEqual(140);
});

test("a fast search never shows skeletons", async ({ page }) => {
  await mockSuggestions(page, {});
  const dialog = await openSearch(page);

  await page.keyboard.type("deck");
  await expect(
    dialog.getByRole("option", { name: "deck result" }),
  ).toBeVisible();
  await page.waitForTimeout(400);

  expect((await searchTimes(page)).shown).toBeUndefined();
});

test("skeletons stay up long enough not to flicker", async ({ page }) => {
  await mockSuggestions(page, { deck: 250 });
  const dialog = await openSearch(page);

  await page.keyboard.type("deck");
  await expect(
    dialog.getByRole("option", { name: "deck result" }),
  ).toBeVisible();

  const times = await searchTimes(page);
  expect(times.showCount).toBe(1);
  expect(times.hidden! - times.shown!).toBeGreaterThanOrEqual(290);
});

test("typing slowly during a slow search keeps the skeletons up", async ({
  page,
}) => {
  await mockSuggestions(page, { d: 1500, de: 1500 });
  const dialog = await openSearch(page);
  const skeletons = dialog.locator('[data-slot="search-skeleton"]');

  await page.keyboard.type("d");
  await expect(skeletons).toHaveCount(3);
  await page.waitForTimeout(400);
  await page.keyboard.type("e");
  await page.waitForTimeout(400);
  await expect(skeletons).toHaveCount(3);
  await expect(dialog.getByText("Loading results")).toBeAttached();

  await expect(dialog.getByRole("option", { name: "de result" })).toBeVisible();
  expect((await searchTimes(page)).showCount).toBe(1);
});

test("refining a search keeps the previous results, dimmed", async ({
  page,
}) => {
  await mockSuggestions(page, { "deck wheels": 1500 });
  const dialog = await openSearch(page);
  const list = dialog.getByRole("listbox");

  await page.keyboard.type("deck");
  const previous = dialog.getByRole("option", { name: "deck result" });
  await expect(previous).toBeVisible();
  await expect(list).not.toHaveAttribute("data-refreshing");

  await page.keyboard.type(" wheels");
  await expect(list).toHaveAttribute("data-refreshing");
  await expect(previous).toBeVisible();
  await expect(dialog.getByText("Loading results")).toBeAttached();

  await expect(
    dialog.getByRole("option", { name: "deck wheels result" }),
  ).toBeVisible();
  await expect(previous).toBeHidden();
  await expect(list).not.toHaveAttribute("data-refreshing");
  expect((await searchTimes(page)).shown).toBeUndefined();
});

test("a limited search still offers all results without repeating the query in the error", async ({
  page,
}) => {
  await page.route("**/meta/search?*", (route) =>
    route.fulfill({ status: 429, headers: { "Retry-After": "20" } }),
  );
  const dialog = await openSearch(page);
  await page.keyboard.type("deck");

  await expect(dialog.getByRole("status")).toHaveText(
    "Results couldn't load. Press Enter to see all results.",
  );
  await expect(dialog.getByRole("listbox")).not.toHaveAttribute(
    "aria-busy",
    "true",
  );
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${storeUrl}/search?q=deck`);
});

test("hovering or focusing the search warms its route once", async ({
  page,
}) => {
  const queries = await mockSuggestions(page, {});
  await page.goto(storeUrl);
  const trigger = page.getByRole("button", { name: "Search", exact: true });
  await page.waitForLoadState("networkidle");

  await trigger.hover();
  await expect.poll(() => queries).toEqual([""]);
  await trigger.focus();
  await page.keyboard.press("/");
  await page.keyboard.type("deck");
  await expect.poll(() => queries).toEqual(["", "deck"]);
});
