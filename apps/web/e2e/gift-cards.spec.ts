import { expect, type Frame, type Page, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  completeStripeCheckout,
  connectDemoStore,
  getGiftCardByCode,
  getGiftCardEmail,
  getOrderGiftCardTotals,
  getStoreSubdomainUrl,
} from "./helpers";

const giftCardCodePattern = /[A-Z0-9]{4}(?:-[A-Z0-9]{4}){3}/;

let storeId: string;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  ({ storeId } = await connectDemoStore());
});

async function findPaymentFrame(page: Page): Promise<Frame> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    for (const frame of page.frames()) {
      const card = frame.getByRole("textbox", { name: "Card number" });
      if (await card.isVisible().catch(() => false)) return frame;
    }
    await page.waitForTimeout(250);
  }
  throw new Error("Timed out waiting for the Stripe Checkout card form.");
}

async function payWithoutShipping(page: Page, email: string) {
  await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//, {
    timeout: 30_000,
  });
  const frame = await findPaymentFrame(page);
  await frame.getByRole("textbox", { name: "Email" }).fill(email);
  await frame
    .getByRole("textbox", { name: "Card number" })
    .fill("4242424242424242");
  await frame.getByRole("textbox", { name: /Expiration/i }).fill("1234");
  await frame.getByRole("textbox", { name: /Security code/i }).fill("424");
  const name = frame.getByRole("textbox", {
    name: /Name on card|Cardholder name/i,
  });
  if (await name.isVisible().catch(() => false)) await name.fill("Sam Lee");
  const zip = frame.getByPlaceholder(/ZIP/i);
  if (await zip.isVisible().catch(() => false)) await zip.fill("94107");
  await frame.getByRole("button", { name: "Pay", exact: true }).click();
}

function main(page: Page) {
  return page.getByRole("main");
}

function getSessionId(page: Page) {
  return new URL(page.url()).searchParams.get("session_id") ?? "";
}

async function addToCart(page: Page, productSlug: string) {
  await page.goto(getStoreSubdomainUrl("kickflip", `/${productSlug}`));
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("link", { name: "View cart" })).toBeVisible();
}

async function applyCode(page: Page, code: string) {
  await page.goto(getStoreSubdomainUrl("kickflip", "/cart"));
  const field = page.getByRole("textbox", {
    name: "Discount or gift card code",
  });
  await field.fill(code.toLowerCase().replaceAll("-", " "));
  await page.getByRole("button", { name: "Apply" }).click();
}

test("a buyer buys a gift card and the recipient spends it over two orders", async ({
  page,
}) => {
  const recipient = `friend-${Date.now()}@example.com`;
  await page.goto(getStoreSubdomainUrl("kickflip", "/gift-cards"));
  // A cold dev server reloads the first page it compiles a few times.
  await main(page)
    .getByText("$25.00", { exact: true })
    .click({ timeout: 90_000 });
  await page.getByLabel("Recipient's email").fill(recipient);
  await page.getByLabel("Recipient's name").fill("Riley");
  await page.getByLabel("Your name").fill("Sam");
  await page.getByRole("button", { name: /Buy for\W*\$25\.00/ }).click();
  await payWithoutShipping(page, `sam-${Date.now()}@example.com`);
  await page.waitForURL(/\/checkout\?session_id=cs_/, { timeout: 45_000 });
  await expect(
    page.getByRole("heading", { name: "Thanks for your order" }),
  ).toBeVisible();

  const purchaseSession = getSessionId(page);
  await expect
    .poll(
      async () => (await getGiftCardEmail(storeId, purchaseSession))?.sentAt,
      {
        timeout: 30_000,
      },
    )
    .toBeTruthy();
  const email = await getGiftCardEmail(storeId, purchaseSession);
  expect(email?.recipientEmail).toBe(recipient);
  const html = await readFile(
    path.join(
      tmpdir(),
      "skateshop-emails",
      `order-email-${email?.emailId}.html`,
    ),
    "utf8",
  );
  const code = html.match(giftCardCodePattern)?.[0] ?? "";
  expect(code).not.toBe("");
  expect((await getGiftCardByCode(storeId, code))?.balance).toBe(2500);

  await addToCart(page, "grip-tape");
  await applyCode(page, code);
  await expect(main(page).getByText(/^Gift card ••••/)).toBeVisible();
  await expect(main(page).getByText("-$9.99")).toBeVisible();
  await expect(
    main(page)
      .getByText(/\$15\.01\W* stays on it/)
      .first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Check out" }).click();
  await completeStripeCheckout(page, recipient);
  await page.waitForURL(/\/checkout\?session_id=cs_/, { timeout: 45_000 });
  await expect(main(page).getByText("−$9.99")).toBeVisible();
  const firstOrder = await getOrderGiftCardTotals(storeId, getSessionId(page));
  expect(firstOrder).toMatchObject({
    status: "paid",
    subtotal: 999,
    giftCardTotal: 999,
    discountTotal: 0,
  });
  expect(firstOrder?.total).toBe(firstOrder?.shippingTotal);
  expect((await getGiftCardByCode(storeId, code))?.balance).toBe(1501);

  await addToCart(page, "grip-tape");
  await addToCart(page, "grip-tape");
  await applyCode(page, code);
  await expect(main(page).getByText("-$15.01")).toBeVisible();
  await page.getByRole("button", { name: "Check out" }).click();
  await completeStripeCheckout(page, recipient);
  await page.waitForURL(/\/checkout\?session_id=cs_/, { timeout: 45_000 });
  await expect(main(page).getByText("−$15.01")).toBeVisible();
  const secondOrder = await getOrderGiftCardTotals(storeId, getSessionId(page));
  expect(secondOrder).toMatchObject({
    status: "paid",
    subtotal: 1998,
    giftCardTotal: 1501,
    discountTotal: 0,
  });
  expect(secondOrder?.total).toBe(
    (secondOrder?.subtotal ?? 0) - 1501 + (secondOrder?.shippingTotal ?? 0),
  );

  const card = await getGiftCardByCode(storeId, code);
  expect(card?.balance).toBe(0);
  expect(card?.ledger).toEqual([
    { kind: "issued", amount: 2500 },
    { kind: "redeemed", amount: -999 },
    { kind: "redeemed", amount: -1501 },
  ]);

  await addToCart(page, "grip-tape");
  await applyCode(page, code);
  await expect(main(page).getByRole("alert")).toHaveText(
    "This gift card has no balance left.",
  );
});
