import { expect, type Frame, type Page, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  completeStripeCheckout,
  connectDemoStore,
  createE2eStripe,
  getGiftCardByCode,
  getGiftCardEmail,
  getOrderGiftCardTotals,
  getOrderTaxRecord,
  getStoreSubdomainUrl,
  issueGiftCard,
  setStoreTax,
  setUpStripeTax,
} from "./helpers";

const giftCardCodePattern = /[A-Z0-9]{4}(?:-[A-Z0-9]{4}){3}/;

let storeId: string;
let stripeAccountId: string;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  ({ storeId, stripeAccountId } = await connectDemoStore());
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

async function waitForClearedCart(page: Page) {
  const sessionId = getSessionId(page);
  await expect
    .poll(async () =>
      (await page.context().cookies()).some(
        (cookie) =>
          cookie.name.startsWith("cart_") &&
          decodeURIComponent(cookie.value).includes(sessionId),
      ),
    )
    .toBe(false);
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
  await waitForClearedCart(page);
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

test("a gift card pays toward tax worked out on the full price, and a refund reverses it", async ({
  page,
}, testInfo) => {
  await setUpStripeTax(stripeAccountId);
  await setStoreTax(storeId, true);
  try {
    const code = await issueGiftCard(storeId, 1000);
    await addToCart(page, "grip-tape");
    await addToCart(page, "grip-tape");
    await applyCode(page, code);
    await expect(main(page).getByText(/^Gift card ••••/)).toBeVisible();

    const address = main(page).getByRole("group", {
      name: "Shipping address",
    });
    await address.getByLabel("Full name").fill("Alex Rivera");
    await address.getByLabel("Address", { exact: true }).fill("185 Berry St");
    await address.getByLabel("City").fill("San Francisco");
    await address.getByLabel("State or region").fill("CA");
    await address.getByLabel("ZIP or postal code").fill("94107");
    await page.getByRole("button", { name: "Check out" }).click();

    await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//, {
      timeout: 30_000,
    });
    await expect(page.getByText("Tax", { exact: true }).first()).toBeVisible({
      timeout: 30_000,
    });
    await page.screenshot({
      path: testInfo.outputPath("stripe-tax-line.png"),
      fullPage: true,
    });
    await payWithoutShipping(page, `tax-${Date.now()}@example.com`);
    await page.waitForURL(/\/checkout\?session_id=cs_/, { timeout: 45_000 });
    const sessionId = getSessionId(page);

    await expect
      .poll(
        async () =>
          (await getOrderTaxRecord(storeId, sessionId))?.taxTransactionId ??
          null,
        { timeout: 30_000 },
      )
      .not.toBeNull();
    const order = await getOrderTaxRecord(storeId, sessionId);
    expect(order).toMatchObject({
      status: "paid",
      subtotal: 1998,
      giftCardTotal: 1000,
    });
    expect(order?.shippingAddress?.postalCode).toBe("94107");
    expect(order?.taxTotal).toBeGreaterThan(0);
    expect(order?.total).toBe(
      1998 + (order?.shippingTotal ?? 0) + (order?.taxTotal ?? 0) - 1000,
    );

    const stripe = createE2eStripe();
    const options = { stripeAccount: stripeAccountId };
    const transactionId = order?.taxTransactionId ?? "";
    const transaction = await stripe.tax.transactions.retrieve(
      transactionId,
      {},
      options,
    );
    const lines = await stripe.tax.transactions.listLineItems(
      transactionId,
      {},
      options,
    );
    const shippingTax = transaction.shipping_cost?.amount_tax ?? 0;
    expect(lines.data.reduce((sum, line) => sum + line.amount, 0)).toBe(1998);
    expect(
      lines.data.reduce((sum, line) => sum + line.amount_tax, 0) + shippingTax,
    ).toBe(order?.taxTotal);

    const taxOnRemainder = await stripe.tax.calculations.create(
      {
        currency: "usd",
        line_items: [
          {
            amount: 1998 - 1000,
            reference: "remainder",
            tax_behavior: "exclusive",
            tax_code: lines.data[0]?.tax_code,
          },
        ],
        customer_details: {
          address: {
            country: "US",
            line1: "185 Berry St",
            city: "San Francisco",
            state: "CA",
            postal_code: "94107",
          },
          address_source: "shipping",
        },
      },
      options,
    );
    expect((order?.taxTotal ?? 0) - shippingTax).toBeGreaterThan(
      taxOnRemainder.tax_amount_exclusive,
    );

    await stripe.refunds.create(
      { payment_intent: order?.paymentIntentId ?? "" },
      options,
    );
    await expect
      .poll(
        async () =>
          (await getOrderTaxRecord(storeId, sessionId))?.taxReversedAmount,
        { timeout: 45_000 },
      )
      .toBe((order?.total ?? 0) + 1000);
    expect((await getGiftCardByCode(storeId, code))?.balance).toBe(1000);
  } finally {
    await setStoreTax(storeId, false);
  }
});
