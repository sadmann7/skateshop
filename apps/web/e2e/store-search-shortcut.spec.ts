import { expect, type Page, test } from "@playwright/test";

import { getPlatformUrl } from "./helpers";

const storeUrl = getPlatformUrl("/s/kickflip");

function searchDialog(page: Page) {
  return page.getByRole("dialog", { name: "Search" });
}

function searchInput(page: Page) {
  return searchDialog(page).getByRole("combobox");
}

async function openStore(page: Page) {
  await page.goto(storeUrl);
  await page.getByRole("button", { name: "Search", exact: true }).waitFor();
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => {
    window.addEventListener("keydown", (event) => {
      document.documentElement.dataset.lastKeyPrevented = String(
        event.defaultPrevented,
      );
    });
  });
}

async function closeSearch(page: Page) {
  await page.keyboard.press("Escape");
  await expect(searchDialog(page)).toBeHidden();
}

function lastKeyPrevented(page: Page) {
  return page.evaluate(() => document.documentElement.dataset.lastKeyPrevented);
}

test("mod+k and / open the store search from the page", async ({ page }) => {
  await openStore(page);

  await page.keyboard.press("ControlOrMeta+k");
  await expect(searchDialog(page)).toBeVisible();
  await expect(searchInput(page)).toBeFocused();
  expect(await lastKeyPrevented(page)).toBe("true");

  await page.keyboard.press("/");
  await expect(searchInput(page)).toHaveValue("/");
  await page.keyboard.press("ControlOrMeta+k");
  await expect(searchDialog(page)).toBeVisible();
  await closeSearch(page);

  await page.keyboard.press("/");
  await expect(searchDialog(page)).toBeVisible();
  await expect(searchInput(page)).toBeFocused();
  await expect(searchInput(page)).toHaveValue("");
  await closeSearch(page);
});

test("in a text field, / types and mod+k still opens the search", async ({
  page,
}) => {
  await openStore(page);
  await page.evaluate(() => {
    const fields = document.createElement("div");
    fields.innerHTML = `
      <input aria-label="Input" />
      <textarea aria-label="Textarea"></textarea>
      <div aria-label="Editor" role="textbox" contenteditable="true"></div>
    `;
    document.body.prepend(fields);
  });

  for (const name of ["Input", "Textarea"]) {
    await page.getByLabel(name).press("/");
    await expect(page.getByLabel(name)).toHaveValue("/");
  }
  await page.getByLabel("Editor").press("/");
  await expect(page.getByLabel("Editor")).toHaveText("/");
  await expect(searchDialog(page)).toBeHidden();

  await page.getByLabel("Input").press("ControlOrMeta+k");
  await expect(searchDialog(page)).toBeVisible();
  await expect(searchInput(page)).toBeFocused();
  expect(await lastKeyPrevented(page)).toBe("true");
  await expect(page.getByLabel("Input")).toHaveValue("/");
});

test("the search tooltip shows its shortcuts", async ({ page }) => {
  await openStore(page);
  const trigger = page.getByRole("button", { name: "Search", exact: true });

  await expect(trigger).toHaveAttribute("aria-keyshortcuts", "Control+K /");
  await trigger.hover();
  const tooltip = page.getByRole("tooltip");
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toHaveText(/^Search\W*Ctrl\+K\W*\/$/);
});

test("a store framed by the storefront editor leaves the keys alone", async ({
  page,
}) => {
  await page.goto(getPlatformUrl("/"));
  await page.evaluate((src) => {
    const frame = document.createElement("iframe");
    frame.src = src;
    frame.title = "Store preview";
    frame.style.cssText = "width:1024px;height:600px";
    document.body.prepend(frame);
  }, storeUrl);
  const store = page.frameLocator('iframe[title="Store preview"]');
  const trigger = store.getByRole("button", { name: "Search", exact: true });
  await expect(trigger).toBeVisible();
  await expect(trigger).not.toHaveAttribute("aria-keyshortcuts");

  await trigger.focus();
  await page.keyboard.press("/");
  await page.keyboard.press("ControlOrMeta+k");
  await expect(store.getByRole("dialog", { name: "Search" })).toBeHidden();
});
