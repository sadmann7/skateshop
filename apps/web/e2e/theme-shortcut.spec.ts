import { expect, type Page, test } from "@playwright/test";

import { getPlatformUrl } from "./helpers";

const html = (page: Page) => page.locator("html");

async function openLanding(page: Page) {
  await page.goto(getPlatformUrl("/"));
  await page.waitForLoadState("networkidle");
  await expect(html(page)).toHaveClass(/\blight\b/);
}

test.use({ colorScheme: "light" });

test("d toggles the platform theme outside text fields", async ({ page }) => {
  await openLanding(page);

  await page.keyboard.press("d");
  await expect(html(page)).toHaveClass(/\bdark\b/);

  await page.keyboard.press("d");
  await expect(html(page)).toHaveClass(/\blight\b/);

  await page.keyboard.press("Shift+D");
  await expect(html(page)).toHaveClass(/\bdark\b/);

  await page.evaluate(() =>
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", { key: "D", code: "KeyD", bubbles: true }),
    ),
  );
  await expect(html(page)).toHaveClass(/\blight\b/);

  await page.keyboard.press("d");
  await page.reload();
  await expect(html(page)).toHaveClass(/\bdark\b/);
});

test("d does nothing in form fields or with modifier keys", async ({
  page,
}) => {
  await openLanding(page);

  await page.evaluate(() => {
    const fields = document.createElement("div");
    fields.innerHTML = `
      <input aria-label="Input" />
      <input aria-label="Checkbox" type="checkbox" />
      <textarea aria-label="Textarea"></textarea>
      <select aria-label="Select"><option>a</option><option>d</option></select>
      <div aria-label="Editor" role="textbox" contenteditable="true"></div>
    `;
    document.body.prepend(fields);
  });

  await page.getByLabel("Input").pressSequentially("dd");
  await expect(page.getByLabel("Input")).toHaveValue("dd");
  await page.getByLabel("Checkbox").press("d");
  await page.getByLabel("Textarea").pressSequentially("dd");
  await expect(page.getByLabel("Textarea")).toHaveValue("dd");
  await page.getByLabel("Select").press("d");
  await page.getByLabel("Editor").pressSequentially("dd");
  await expect(page.getByLabel("Editor")).toHaveText("dd");
  await page.getByLabel("Editor").blur();

  for (const key of ["Control+d", "Alt+d", "Meta+d"]) {
    await page.keyboard.press(key);
  }

  await expect(html(page)).toHaveClass(/\blight\b/);
  expect(
    await page.evaluate(() => localStorage.getItem("platform-theme")),
  ).toBeNull();
});
