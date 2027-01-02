import { expect, type Locator, test } from "@playwright/test";
import { render, toPlainText } from "@react-email/render";
import { createDb, getDatabaseUrl } from "@skateshop/db";
import { createElement } from "react";

import { OrderEmail } from "../src/emails/order-email";
import {
  addStoreProduct,
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  getStoreSubdomainUrl,
  getStoreVariants,
  removeStore,
  signInAsOwner,
} from "./helpers";

const slug = "variant-direction-e2e";
const sessionId = "cs_e2e_variant_direction";
const statusToken = "0123456789abcdef".repeat(4);
const black = "أسود";
const board = "لوح سكيت";
const wheels = "عجلات";
const items = [
  { name: board, variant: '8.5"' },
  { name: `${board} 8.25`, variant: "99A" },
  { name: `${wheels}!`, variant: '8.5" / Black' },
  { name: wheels, variant: `${black} / 8.5"` },
  { name: "Deck", variant: `${black} / 99A` },
];
const drawnVariants = [
  '8.5"',
  "99A",
  '8.5" / Black',
  `8.5" / ${reverse(black)}`,
  `99A / ${reverse(black)}`,
];
const drawnNames = [
  reverse(board),
  `8.25 ${reverse(board)}`,
  `!${reverse(wheels)}`,
  reverse(wheels),
  "Deck",
];
const drawnLines = drawnNames.map(
  (name, index) => `${name} · ${drawnVariants[index]}`,
);
let orderId = "";
let ownerId = "";
let storeId = "";

function reverse(text: string) {
  return Array.from(text, (_, index) => text.at(-index - 1)).join("");
}

async function query<T>(text: string, values: unknown[]) {
  const db = createDb(getDatabaseUrl());
  try {
    return (await db.$client.query(text, values)).rows as T[];
  } finally {
    await db.$client.end();
  }
}

async function getDrawnText(locator: Locator) {
  await expect(locator.first()).toBeVisible();
  const lines = await locator.evaluateAll((elements) =>
    elements.map((element) => {
      const characters: { value: string; left: number; middle: number }[] = [];
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent ?? "";
        for (let index = 0; index < text.length; index++) {
          const range = document.createRange();
          range.setStart(node, index);
          range.setEnd(node, index + 1);
          const { width, left, top, bottom } = range.getBoundingClientRect();
          if (width > 0) {
            const middle = (top + bottom) / 2;
            characters.push({ value: text[index]!, left, middle });
          }
        }
      }
      return characters
        .sort((a, b) =>
          Math.abs(a.middle - b.middle) > 6
            ? a.middle - b.middle
            : a.left - b.left,
        )
        .map((character) => character.value)
        .join("");
    }),
  );
  return lines.join("\n");
}

async function expectDrawn(locator: Locator, expected: string[]) {
  const drawn = await getDrawnText(locator);
  for (const text of expected) expect.soft(drawn).toContain(text);
}

test.beforeAll(async () => {
  ownerId = await getOwnerId();
  ({ storeId } = await createStoreWithProduct(slug, ownerId, ["ar", "en"]));
  await query(
    "update skateshop.stores set default_locale = 'ar' where id = $1",
    [storeId],
  );
  for (const [index, item] of items.entries()) {
    await addStoreProduct(storeId, {
      status: "active",
      locale: "ar",
      name: item.name,
      description: null,
      slug: `item-${index}`,
      variants: [{ name: item.variant, sku: null, price: 1000, inventory: 20 }],
    });
  }
  const [order] = await query<{ id: string }>(
    `insert into skateshop.orders
       (store_id, status, email, locale, currency, subtotal, total, stripe_account_id, stripe_checkout_session_id, stripe_payment_intent_id, status_token, paid_at)
     values ($1, 'paid', 'buyer@example.com', 'ar', 'usd', 5000, 5000, 'acct_e2e_direction', $2, 'pi_e2e_variant_direction', $3, now())
     returning id`,
    [storeId, sessionId, statusToken],
  );
  orderId = order!.id;
  await query(
    `insert into skateshop.order_items
       (order_id, store_id, product_name, variant_name, unit_price, quantity)
     select $1, $2, name, variant, 1000, 1
     from unnest($3::text[], $4::text[]) as item (name, variant)`,
    [
      orderId,
      storeId,
      items.map((item) => item.name),
      items.map((item) => item.variant),
    ],
  );
});

test.afterAll(async () => {
  await removeStore(slug);
});

test("the dashboard draws each variant whole, after its product name", async ({
  page,
}) => {
  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}`));
  await expectDrawn(
    page
      .getByRole("region", { name: "Recent orders" })
      .locator("li span")
      .filter({ hasText: "99A" })
      .first(),
    drawnNames.map((name, index) => `${name} ${drawnVariants[index]}`),
  );

  await page.goto(getPlatformUrl(`/dashboard/${slug}/inventory`));
  await expectDrawn(
    page.locator("[role=row]:has([role=gridcell]) [data-column-id=variant]"),
    drawnVariants,
  );

  await page.goto(getPlatformUrl(`/dashboard/${slug}/analytics`));
  await page.getByRole("radio", { name: "Variants" }).click();
  await expectDrawn(page.locator("main ol > li").filter({ hasText: "99A" }), [
    drawnVariants[1]!,
    drawnVariants[4]!,
  ]);

  await page.goto(getPlatformUrl(`/packing-slips/${slug}?orders=${orderId}`));
  await expectDrawn(page.locator("tbody td:first-child"), drawnVariants);

  await page.goto(getPlatformUrl(`/dashboard/${slug}/orders/${orderId}`));
  await expectDrawn(
    page.getByRole("region", { name: "Items" }).getByRole("listitem"),
    drawnLines,
  );
  await page.getByRole("button", { name: "Refund", exact: true }).click();
  await page.getByText("Some items").click();
  await expectDrawn(page.getByRole("dialog").getByRole("listitem"), drawnLines);
});

test("the store draws each variant whole in both directions", async ({
  page,
}) => {
  const variants = await getStoreVariants(storeId);
  const lines = items.map((item) => [
    variants.find((variant) => variant.name === item.variant)!.id,
    1,
  ]);
  await page.context().addCookies([
    {
      name: `cart_${storeId}`,
      value: encodeURIComponent(JSON.stringify({ l: lines })),
      url: getStoreSubdomainUrl(slug),
    },
  ]);
  for (const path of [
    "/cart",
    "/en/cart",
    `/checkout?session_id=${sessionId}`,
    `/en/checkout?session_id=${sessionId}`,
    `/orders/${statusToken}`,
  ]) {
    await page.goto(getStoreSubdomainUrl(slug, path));
    await expectDrawn(
      page.locator("main li").filter({ hasText: "$10.00" }),
      drawnVariants,
    );
  }
});

for (const [locale, direction] of [
  ["en", "ltr"],
  ["ar", "rtl"],
] as const) {
  test(`the ${locale} order email draws each variant whole`, async ({
    page,
  }) => {
    const content = {
      locale,
      direction,
      subject: "",
      preview: "",
      brand: {
        name: "Rayo",
        initial: "R",
        logoUrl: null,
        accent: "#000000",
        accentForeground: "#FFFFFF",
      },
      heading: "",
      intro: "",
      orderLabel: "",
      tracking: null,
      itemsLabel: "",
      items: items.map((item) => ({
        ...item,
        quantity: "1",
        price: "$10.00",
        imageUrl: null,
      })),
      totals: [],
      shipTo: null,
      action: { label: "", href: "https://example.com" },
      review: null,
      footer: "",
    };
    const html = await render(createElement(OrderEmail, { content }));
    if (direction === "rtl") {
      expect(toPlainText(html)).toContain('\u20688.5"\u2069 · 1');
    }
    await page.setContent(html);
    await expectDrawn(
      page.locator("td > p").filter({ hasText: " · 1" }),
      drawnVariants,
    );
  });
}
