import { expect, type Locator, test } from "@playwright/test";
import { placeholderOwnerId } from "@skateshop/db/seed";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  setDemoStoreOwner,
  signInAsOwner,
} from "./helpers";

const store = "rayo";
// Rayo's handles are Arabic, which the handle check rejects, so saving uses kickflip.
const savingStore = "kickflip";
const noticeStore = "product-notice-e2e";

test.afterAll(async () => {
  await setDemoStoreOwner(store, placeholderOwnerId);
  await setDemoStoreOwner(savingStore, placeholderOwnerId);
  await removeStore(noticeStore);
});

test.beforeEach(async ({ page }) => {
  const ownerId = await getOwnerId();
  await setDemoStoreOwner(store, ownerId);
  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${store}/products/new`));
});

function getLuminance([r = 0, g = 0, b = 0]: number[]) {
  const [red = 0, green = 0, blue = 0] = [r, g, b].map((value) => {
    const channel = value / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

async function getPlaceholderContrast(input: Locator) {
  const [placeholder = [], ...backgrounds] = await input.evaluate((element) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("No canvas context.");
    const colors = [getComputedStyle(element, "::placeholder").color];
    for (let node: Element | null = element; node; node = node.parentElement) {
      colors.push(getComputedStyle(node).backgroundColor);
    }
    return colors.map((color) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return [...context.getImageData(0, 0, 1, 1).data];
    });
  });
  const background = backgrounds.find((color) => color[3] !== 0) ?? [];
  const [lighter = 0, darker = 0] = [
    getLuminance(placeholder),
    getLuminance(background),
  ].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

test("every text field shows a readable placeholder", async ({ page }) => {
  const fields = [
    page.getByLabel("Name", { exact: true }),
    page.getByLabel("Description", { exact: true }),
    page.getByLabel("URL handle", { exact: true }),
    page.getByLabel("SKU"),
    page.getByLabel("Price"),
  ];

  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.evaluate((theme) => {
      document.documentElement.classList.toggle("dark", theme === "dark");
    }, scheme);
    for (const field of fields) {
      await expect(field).toHaveAttribute("placeholder", /\S/);
      expect(await getPlaceholderContrast(field)).toBeGreaterThanOrEqual(3);
    }
  }
});

test("the URL handle follows the name until it's edited", async ({ page }) => {
  const name = page.getByLabel("Name", { exact: true });
  const handle = page.getByLabel("URL handle", { exact: true });

  await name.fill('Classic popsicle deck 8.25"');
  await expect(handle).toHaveValue("classic-popsicle-deck-8-25");
  await expect(handle).toHaveAccessibleDescription(
    /\/classic-popsicle-deck-8-25$/,
  );

  await handle.fill("classic-deck");
  await name.fill("Street wheels 52mm");
  await expect(handle).toHaveValue("classic-deck");

  await handle.fill("Bad handle!");
  await handle.blur();
  await expect(page.locator("[data-slot=field-error]")).toHaveText(
    "Use lowercase letters and numbers in any language, joined by single hyphens.",
  );
  await expect(handle).toHaveAttribute("aria-invalid", "true");
});

test("the header tracks unsaved changes and Discard reverts them", async ({
  page,
}) => {
  const discard = page.getByRole("button", { name: "Discard" });

  await expect(discard).toBeDisabled();
  await page.evaluate(() => {
    window.addEventListener("keydown", (event) => {
      document.body.dataset.savePrevented = String(event.defaultPrevented);
    });
  });
  await page.getByLabel("Name", { exact: true }).press("ControlOrMeta+s");
  await expect(page.locator("body")).toHaveAttribute(
    "data-save-prevented",
    "true",
  );
  await page.getByLabel("Name", { exact: true }).fill("Grip tape sheet");
  await expect(
    page.getByRole("status").filter({ hasText: /^Unsaved changes$/ }),
  ).toBeVisible();

  await discard.click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("URL handle", { exact: true })).toHaveValue("");
  await expect(discard).toBeDisabled();
});

test("saving twice in a row changes stock only once", async ({ page }) => {
  const { productId } = await setDemoStoreOwner(
    savingStore,
    await getOwnerId(),
  );
  await page.goto(
    getPlatformUrl(`/dashboard/${savingStore}/products/${productId}`),
  );
  const stock = page.getByLabel("Stock").first();
  const target = String(Number(await stock.inputValue()) + 5);

  await stock.fill(target);
  await page
    .locator("form")
    .filter({ has: stock })
    .evaluate((form: HTMLFormElement) => {
      form.requestSubmit();
      form.requestSubmit();
    });
  await expect(page.getByRole("status").first()).toHaveText("Saved");

  await page.reload();
  await expect(page.getByLabel("Stock").first()).toHaveValue(target);
});

test("New product opens empty again after creating one", async ({ page }) => {
  const name = page
    .getByLabel("Name", { exact: true })
    .filter({ visible: true });
  await name.fill(`Wax block ${Date.now()}`);
  await page.getByLabel("Price").fill("6.50");
  await page.getByRole("button", { name: "Create" }).click();
  await page.waitForURL(/\/products\/[0-9a-f-]{36}(\?created=1)?$/);

  await page
    .getByRole("link", { name: "Products", exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await page.getByRole("link", { name: "Add product" }).first().click();
  await expect(page).toHaveURL(/\/products\/new$/);
  await expect(name).toHaveValue("");
  await expect(
    page.getByLabel("URL handle").filter({ visible: true }),
  ).toHaveValue("");
  await expect(
    page.getByRole("button", { name: "Discard" }).filter({ visible: true }),
  ).toBeDisabled();
});

test("leaving through a link with unsaved changes asks first", async ({
  page,
}) => {
  await page.getByLabel("Name", { exact: true }).fill("Bearing set");
  const back = page.getByRole("link", { name: "Products", exact: true });

  page.once("dialog", (dialog) => dialog.dismiss());
  await back.first().click();
  await expect(page).toHaveURL(/\/products\/new$/);
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
    "Bearing set",
  );

  page.once("dialog", (dialog) => dialog.accept());
  await back.first().click();
  await expect(page).toHaveURL(/\/products$/);
});

test("a new product says it starts as a draft, how to publish it, and that shipping is free", async ({
  page,
}) => {
  await createStoreWithProduct(noticeStore, await getOwnerId(), ["en"]);
  await page.goto(getPlatformUrl(`/dashboard/${noticeStore}/products/new`));
  await expect(
    page.getByText("Shipping is free for buyers until you add a rate in"),
  ).toBeVisible();
  await expect(
    page.getByText("Hidden from buyers until you set it to Active."),
  ).toBeVisible();

  const name = page
    .getByLabel("Name", { exact: true })
    .filter({ visible: true });
  await name.fill(`Riser pads ${Date.now()}`);
  await page.getByLabel("Price").fill("4.00");
  await page.getByRole("button", { name: "Create" }).click();

  const notice = page
    .getByRole("status")
    .filter({ hasText: "Product created" });
  await expect(notice).toContainText(
    "It's saved as a draft, so buyers can't see it yet. When it's ready, set Status to Active and save.",
  );
  await expect(page).toHaveURL(/\/products\/[0-9a-f-]{36}$/);
  await notice.getByRole("button", { name: "Dismiss" }).click();
  await expect(notice).toHaveCount(0);
  await expect(name).toBeFocused();

  await name.fill(`${await name.inputValue()} v2`);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status").first()).toHaveText("Saved");
  await expect(page).toHaveURL(/\/products\/[0-9a-f-]{36}$/);
  await page.reload();
  await expect(name).toHaveValue(/ v2$/);
  await expect(page.getByText("Product created")).toHaveCount(0);
});

test("an active product created before payments are set up says buyers can't order it yet", async ({
  page,
}) => {
  await createStoreWithProduct(noticeStore, await getOwnerId(), ["en"]);
  await page.goto(getPlatformUrl(`/dashboard/${noticeStore}/products/new`));
  await page
    .getByLabel("Name", { exact: true })
    .filter({ visible: true })
    .fill(`Hardware ${Date.now()}`);
  await page.getByLabel("Price").fill("3.00");
  await page.getByLabel("Stock").fill("5");
  await page.getByRole("combobox", { name: "Status" }).click();
  await page.getByRole("option", { name: "Active" }).click();
  await page.getByRole("button", { name: "Create" }).click();

  const notice = page
    .getByRole("status")
    .filter({ hasText: "Product created" });
  await expect(notice).toContainText(
    "It's in your store now. Buyers can't order it until you set up payments.",
  );
  await expect(
    notice.getByRole("link", { name: "set up payments" }),
  ).toHaveAttribute("href", `/dashboard/${noticeStore}/payments`);
});
