import { expect, type Page, test } from "@playwright/test";
import { placeholderOwnerId } from "@skateshop/db/seed";

import {
  connectDemoStore,
  createE2eStripe,
  fillStripeCheckout,
  getDiscountCodeRow,
  getOrderDiscount,
  getOwnerId,
  getPlatformUrl,
  getStoreSubdomainUrl,
  payStripeCheckout,
  removeStripeDiscounts,
  setDemoStoreOwner,
  signInAsOwner,
} from "./helpers";

const prefix = `E2E${Date.now().toString(36).toUpperCase()}`;
const limitedCode = `${prefix}TEN`;
const minimumCode = `${prefix}BIG`;
const datedCode = `${prefix}DAY`;

let storeId: string;
let ownerId: string;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  ({ storeId } = await connectDemoStore());
  ownerId = await getOwnerId();
  await setDemoStoreOwner("kickflip", ownerId);
});

test.afterAll(async () => {
  await removeStripeDiscounts(storeId, prefix);
  await setDemoStoreOwner("kickflip", placeholderOwnerId);
});

async function openDiscounts(page: Page) {
  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl("/dashboard/kickflip/discounts"));
  await expect(
    page.getByRole("heading", { level: 1, name: "Discounts" }),
  ).toBeVisible();
}

async function createCode(
  page: Page,
  fields: {
    code: string;
    kind?: "Percentage" | "Fixed amount";
    value: string;
    minimum?: string;
    limit?: string;
  },
) {
  await page.getByRole("button", { name: "New code" }).click();
  const dialog = page.getByRole("dialog", { name: "New discount code" });
  await dialog
    .getByRole("textbox", { name: "Code", exact: true })
    .fill(fields.code.toLowerCase());
  if (fields.kind)
    await dialog.getByRole("radio", { name: fields.kind }).check();
  await dialog
    .getByRole("textbox", { name: /^(Percentage|Amount) off$/ })
    .fill(fields.value);
  if (fields.minimum) {
    await dialog
      .getByRole("textbox", { name: /Minimum order/ })
      .fill(fields.minimum);
  }
  if (fields.limit) {
    await dialog
      .getByRole("textbox", { name: /Usage limit/ })
      .fill(fields.limit);
  }
  await dialog.getByRole("button", { name: "Create code" }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
}

function codeRow(page: Page, code: string) {
  return page.getByRole("listitem").filter({ hasText: code });
}

async function openCart(page: Page) {
  await page.goto(getStoreSubdomainUrl("kickflip", "/classic-deck"));
  await page.getByRole("radio", { name: '8.25"' }).check();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await page.getByRole("link", { name: "View cart" }).click();
  await expect(
    page.getByRole("textbox", { name: "Discount or gift card code" }),
  ).toBeVisible();
}

async function applyCode(page: Page, code: string) {
  await page
    .getByRole("textbox", { name: "Discount or gift card code" })
    .fill(code.toLowerCase());
  await page.getByRole("button", { name: "Apply" }).click();
}

function cartSummary(page: Page) {
  return page.getByRole("region", { name: "Summary" });
}

function cartAlert(page: Page, text: string) {
  return page.getByRole("alert").filter({ hasText: text });
}

test("an owner's code takes money off a buyer's order and shows on it", async ({
  page,
}) => {
  await openDiscounts(page);
  await createCode(page, { code: limitedCode, value: "10", limit: "1" });
  await expect(codeRow(page, limitedCode)).toContainText("10% off");
  await expect(codeRow(page, limitedCode)).toContainText("0 / 1");
  await expect(codeRow(page, limitedCode)).toContainText("Active");

  await createCode(page, {
    code: minimumCode,
    kind: "Fixed amount",
    value: "5",
    minimum: "10000",
  });
  await expect(codeRow(page, minimumCode)).toContainText("$5.00 off");
  await expect(codeRow(page, minimumCode)).toContainText(
    "Orders from $10,000.00",
  );

  await openCart(page);

  await applyCode(page, `${prefix}NOPE`);
  await expect(
    cartAlert(page, "This code doesn't exist in this store."),
  ).toBeVisible();

  await applyCode(page, minimumCode);
  await expect(
    cartSummary(page)
      .getByText("This code needs a subtotal of $10,000.00 or more.")
      .first(),
  ).toBeVisible();
  await expect(
    cartSummary(page).getByText("Total", { exact: true }),
  ).toBeHidden();

  await applyCode(page, limitedCode);
  await expect(
    cartSummary(page).getByRole("button", { name: `Remove ${limitedCode}` }),
  ).toBeVisible();
  await expect(
    cartSummary(page).getByText("Total", { exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Check out" }).click();
  await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//, {
    timeout: 30_000,
  });
  await expect(page.getByText(limitedCode).first()).toBeVisible();
  await expect(page.getByText("10% off").first()).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Add promotion code" }),
  ).toHaveCount(0);

  await fillStripeCheckout(page, `buyer-${Date.now()}@example.com`);
  await payStripeCheckout(page);
  await page.waitForURL(/\/checkout\?session_id=cs_/, { timeout: 45_000 });
  const sessionId = new URL(page.url()).searchParams.get("session_id") ?? "";

  const order = await getOrderDiscount(storeId, sessionId);
  expect(order?.status).toBe("paid");
  expect(order?.discountCode).toBe(limitedCode);
  expect(order?.discountCodeId).toBe(
    (await getDiscountCodeRow(storeId, limitedCode))?.id,
  );
  expect(order?.discountTotal).toBe(Math.round((order?.subtotal ?? 0) / 10));
  expect(order?.total).toBe(
    (order?.subtotal ?? 0) -
      (order?.discountTotal ?? 0) +
      (order?.shippingTotal ?? 0),
  );

  await openDiscounts(page);
  await expect(codeRow(page, limitedCode)).toContainText("1 / 1");
  await expect(codeRow(page, limitedCode)).toContainText("Used up");

  await page.goto(getPlatformUrl(`/dashboard/kickflip/orders/${order?.id}`));
  await expect(page.getByText(`Discount · ${limitedCode}`)).toBeVisible();
});

test("a code that reached its usage limit is refused in the cart", async ({
  page,
}) => {
  await openCart(page);
  await applyCode(page, limitedCode);
  await expect(
    cartAlert(page, "This code has reached its limit."),
  ).toBeVisible();
  await expect(
    cartSummary(page).getByRole("button", { name: `Remove ${limitedCode}` }),
  ).toBeHidden();
});

test("an owner picks a code's last day from the calendar and clears it", async ({
  page,
}) => {
  await openDiscounts(page);
  await page.getByRole("button", { name: "New code" }).click();
  const dialog = page.getByRole("dialog", { name: "New discount code" });
  await dialog
    .getByRole("textbox", { name: "Code", exact: true })
    .fill(datedCode);
  await dialog.getByRole("textbox", { name: "Percentage off" }).fill("15");

  const lastDay = dialog.getByRole("button", { name: /^Last day/ });
  await expect(lastDay).toHaveAccessibleName("Last day optional No end date");
  await lastDay.press("Enter");
  const calendar = page.getByRole("dialog", { name: "Choose date" });
  await expect(calendar.getByRole("grid")).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(calendar).toBeHidden();
  await expect(lastDay).toBeFocused();

  const day = new Date(Date.now() + 3 * 86_400_000);
  const shortDay = day.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  await expect(lastDay).toContainText(shortDay);
  await dialog.getByRole("button", { name: "Create code" }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  await expect(codeRow(page, datedCode)).toContainText(`Through ${shortDay}`);

  await page.getByRole("button", { name: `Actions for ${datedCode}` }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  const editDialog = page.getByRole("dialog", { name: `Edit ${datedCode}` });
  const editLastDay = editDialog.getByRole("button", { name: /^Last day/ });
  await expect(editLastDay).toContainText(shortDay);
  await editLastDay.press("Space");
  await expect(calendar).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(calendar).toBeHidden();
  await expect(editDialog).toBeVisible();
  await expect(editLastDay).toBeFocused();
  await editLastDay.click();
  await page.getByRole("button", { name: "Clear date" }).click();
  await expect(editLastDay).toBeFocused();
  await expect(editLastDay).toHaveText("No end date");
  await editDialog.getByRole("button", { name: "Save code" }).click();
  await expect(editDialog).toBeHidden({ timeout: 30_000 });
  await expect(codeRow(page, datedCode)).not.toContainText("Through");
});

test("ending and deleting codes turns them off in Stripe", async ({ page }) => {
  const stripe = createE2eStripe();
  await openDiscounts(page);

  await page
    .getByRole("button", { name: `Actions for ${minimumCode}` })
    .click();
  await page.getByRole("menuitem", { name: "End code" }).click();
  await page.getByRole("button", { name: "End code" }).click();
  await expect(codeRow(page, minimumCode)).toContainText("Ended");

  const ended = await getDiscountCodeRow(storeId, minimumCode);
  expect(ended).toBeTruthy();
  const endedPromotion = await stripe.promotionCodes.retrieve(
    ended!.stripePromotionCodeId,
    {},
    { stripeAccount: ended!.stripeAccountId },
  );
  expect(endedPromotion.active).toBe(false);

  await page
    .getByRole("button", { name: `Actions for ${limitedCode}` })
    .click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete code" }).click();
  await expect(codeRow(page, limitedCode)).toBeHidden();

  const deleted = await getDiscountCodeRow(storeId, limitedCode);
  expect(deleted?.deletedAt).toBeTruthy();
  await expect(
    stripe.coupons.retrieve(
      deleted!.stripeCouponId,
      {},
      { stripeAccount: deleted!.stripeAccountId },
    ),
  ).rejects.toMatchObject({ code: "resource_missing" });
});
