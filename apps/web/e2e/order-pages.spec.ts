import { expect, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";

const sessionId = "cs_e2e_order_pages";
const statusToken = "fedcba9876543210".repeat(4);
let orderId = "";

async function query<T extends Record<string, unknown>>(
  text: string,
  values: unknown[],
) {
  const db = createDb(getDatabaseUrl());
  try {
    return (await db.$client.query<T>(text, values)).rows;
  } finally {
    await db.$client.end();
  }
}

test.beforeAll(async () => {
  await query(
    "delete from skateshop.orders where stripe_checkout_session_id = $1",
    [sessionId],
  );
  const [order] = await query<{ id: string }>(
    `insert into skateshop.orders
       (store_id, status, email, locale, currency, subtotal, total, stripe_account_id, stripe_checkout_session_id, tracking_number, status_token, paid_at, shipped_at)
     select id, 'fulfilled', 'buyer@example.com', 'en', 'usd', 5999, 5999, 'acct_e2e_order_pages', $1, '1Z999AA10123456784', $2, now(), now()
     from skateshop.stores where slug = 'kickflip'
     returning id`,
    [sessionId, statusToken],
  );
  orderId = order?.id ?? "";
  expect(orderId).not.toBe("");
});

test.afterAll(async () => {
  if (orderId) {
    await query("delete from skateshop.orders where id = $1", [orderId]);
  }
});

test("the confirmation page shows the order number", async ({ page }) => {
  await page.goto(`/s/kickflip/checkout?session_id=${sessionId}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Your order is on its way" }),
  ).toBeVisible();
  await expect(page.getByRole("main")).toContainText(
    `#${orderId.slice(0, 8).toUpperCase()}`,
  );
});

test("the order status page links the tracking number to its carrier", async ({
  page,
}) => {
  await page.goto(`/s/kickflip/orders/${statusToken}`);
  const link = page.getByRole("link", { name: /1Z999AA10123456784/ });
  await expect(link).toHaveAttribute(
    "href",
    "https://www.ups.com/track?tracknum=1Z999AA10123456784",
  );
  await expect(link).toContainText("UPS");
});
