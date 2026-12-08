import { expect, type Locator, type Page, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";

import { getStoreSubdomainUrl } from "./helpers";

const email = "buyer-ar+clerk_test@example.com";
const trackingNumber = "9400 1118 9922 3456 7890 12";

async function query<T>(sql: string, params: unknown[] = []) {
  const db = createDb(getDatabaseUrl());
  try {
    return (await db.$client.query(sql, params)).rows as T[];
  } finally {
    await db.$client.end();
  }
}

async function insertOrder(status: "paid" | "fulfilled") {
  const [order] = await query<{ id: string; sessionId: string }>(
    `insert into skateshop.orders
       (store_id, status, email, locale, currency, subtotal, total, stripe_account_id,
        stripe_checkout_session_id, paid_at, shipped_at, tracking_number)
     select id, $1, $2, 'ar', 'aed', 22900, 22900, 'acct_e2e_rtl',
       'cs_e2e_' || gen_random_uuid(), now(), $3, $4
     from skateshop.stores where slug = 'rayo'
     returning id, stripe_checkout_session_id as "sessionId"`,
    [
      status,
      email,
      status === "fulfilled" ? new Date() : null,
      status === "fulfilled" ? trackingNumber : null,
    ],
  );
  return order!;
}

async function getLineTops(page: Page, value: string) {
  return page.evaluate((value) => {
    const walker = document.createTreeWalker(
      document.querySelector("main")!,
      NodeFilter.SHOW_TEXT,
    );
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? "";
      const start = text.indexOf(value);
      if (start === -1) continue;
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, start + value.length);
      return [
        ...new Set(
          [...range.getClientRects()].map((rect) => Math.round(rect.top)),
        ),
      ];
    }
    return null;
  }, value);
}

async function getLeft(root: Locator, value: string, offset: number) {
  return root.evaluate(
    (element, { value, offset }) => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const start = (node.textContent ?? "").indexOf(value);
        if (start === -1) continue;
        const range = document.createRange();
        range.setStart(node, start + offset);
        range.setEnd(node, start + offset + 1);
        return range.getBoundingClientRect().left;
      }
      return null;
    },
    { value, offset },
  );
}

test.describe("Arabic order pages", () => {
  const orderIds: string[] = [];

  test.afterAll(async () => {
    await query("delete from skateshop.orders where id = any($1::uuid[])", [
      orderIds,
    ]);
  });

  for (const width of [390, 1280]) {
    test(`keep the email and tracking number whole at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 });
      const paid = await insertOrder("paid");
      orderIds.push(paid.id);
      const shipped = await insertOrder("fulfilled");
      orderIds.push(shipped.id);

      await page.goto(
        getStoreSubdomainUrl("rayo", `/checkout?session_id=${paid.sessionId}`),
      );
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.getByText("شكرًا لطلبك")).toBeVisible();
      expect(await getLineTops(page, email)).toHaveLength(1);

      await page.goto(
        getStoreSubdomainUrl(
          "rayo",
          `/checkout?session_id=${shipped.sessionId}`,
        ),
      );
      await expect(page.getByText(/رقم التتبع/)).toBeVisible();
      expect(await getLineTops(page, trackingNumber)).toHaveLength(1);
    });
  }
});

test("an Arabic sold-out note keeps a variant name left to right", async ({
  page,
}) => {
  const [variant] = await query<{ id: string; inventory: number }>(
    `select v.id, v.inventory from skateshop.variants v
     join skateshop.stores s on s.id = v.store_id
     where s.slug = 'rayo' and v.name = '8.25"'
       and exists (select 1 from skateshop.variants other
         where other.product_id = v.product_id and other.id <> v.id and other.inventory > 0)
     order by v.position limit 1`,
  );
  const [product] = await query<{ slug: string }>(
    `select t.slug from skateshop.product_translations t
     join skateshop.variants v on v.product_id = t.product_id
     where v.id = $1 and t.locale = 'ar'`,
    [variant!.id],
  );
  await query(
    "update skateshop.variants set inventory = inventory - $2 where id = $1",
    [variant!.id, variant!.inventory],
  );
  try {
    await page.goto(
      getStoreSubdomainUrl("rayo", `/${encodeURIComponent(product!.slug)}`),
    );
    const note = page.getByText(/نفد خيار/);
    await expect(note).toBeVisible();
    const lastDigit = await getLeft(note, '8.25"', 3);
    const quote = await getLeft(note, '8.25"', 4);
    expect(lastDigit).not.toBeNull();
    expect(quote).toBeGreaterThan(lastDigit!);
  } finally {
    await query(
      "update skateshop.variants set inventory = inventory + $2 where id = $1",
      [variant!.id, variant!.inventory],
    );
  }
});
