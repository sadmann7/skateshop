import { expect, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";
import { placeholderOwnerId } from "@skateshop/db/seed";

import {
  getOwnerId,
  getPlatformUrl,
  setDemoStoreOwner,
  signInAsOwner,
} from "./helpers";

const store = "kickflip";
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

test.afterAll(async () => {
  if (orderId) {
    await query("delete from skateshop.orders where id = $1", [orderId]);
  }
  await setDemoStoreOwner(store, placeholderOwnerId);
});

test("an owner marks a paid order shipped with a tracking number", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const [{ id: storeId } = { id: "" }] = await query<{ id: string }>(
    "select id from skateshop.stores where slug = $1",
    [store],
  );
  const [order] = await query<{ id: string }>(
    `insert into skateshop.orders
       (store_id, status, email, locale, currency, subtotal, total, stripe_account_id, stripe_checkout_session_id, shipping_address, paid_at)
     values ($1, 'paid', 'ship@example.com', 'en', 'usd', 5999, 5999, 'acct_e2e_ship', 'cs_e2e_' || gen_random_uuid(), $2, now())
     returning id`,
    [
      storeId,
      JSON.stringify({
        name: "Kai Lani",
        line1: "2005 Kalia Rd",
        city: "Honolulu",
        state: "HI",
        postalCode: "96815",
        country: "US",
      }),
    ],
  );
  orderId = order?.id ?? "";
  expect(orderId).not.toBe("");

  const ownerId = await getOwnerId();
  await setDemoStoreOwner(store, ownerId);
  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${store}/orders/${orderId}`));

  await expect(page.getByText("Honolulu, HI 96815")).toBeVisible();
  const form = page.getByRole("form", { name: "Ready to ship" });
  await form.getByLabel(/Tracking number/).fill("1Z999AA10123456784");
  await form.getByRole("button", { name: "Mark as shipped" }).click();

  await expect(page.getByRole("form", { name: "Shipped" })).toBeVisible();
  await expect(
    page.getByText("marked it shipped · tracking 1Z999AA10123456784"),
  ).toBeVisible();
  const tracking = page.getByLabel(/Tracking number/);
  await tracking.fill("1Z999AA10123456799");
  const saved = page.getByRole("status").filter({ hasText: /^Saved\.?$/ });
  await expect(saved).toBeHidden();
  const card = page.getByRole("form", { name: "Shipped" });
  const { height } = (await card.boundingBox())!;
  await tracking.press("Enter");
  await expect(
    page.getByText("changed the tracking number to 1Z999AA10123456799"),
  ).toBeVisible();
  await expect(saved).toBeVisible();
  expect((await card.boundingBox())!.height).toBe(height);
  await expect(tracking).toBeFocused();

  const longTracking = "9".repeat(100);
  await tracking.fill(longTracking);
  const save = page.getByRole("button", { name: "Save tracking" });
  await save.click();
  await expect(
    page.getByText(`changed the tracking number to ${longTracking}`),
  ).toBeVisible();
  await expect(save).toBeFocused();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);

  const [savedOrder] = await query<{ status: string; tracking_number: string }>(
    "select status, tracking_number from skateshop.orders where id = $1",
    [orderId],
  );
  expect(savedOrder).toEqual({
    status: "fulfilled",
    tracking_number: "9".repeat(100),
  });

  const note = page.getByRole("textbox", { name: "Private note" });
  await note.fill("Buyer asked for gift wrap.");
  await note.press("ControlOrMeta+Enter");
  await expect(page.getByText("Buyer asked for gift wrap.")).toBeVisible();
  await expect(note).toHaveValue("");
  await page.reload();
  await expect(page.getByText("added a private note")).toBeVisible();
  await expect(page.getByText("Buyer asked for gift wrap.")).toBeVisible();
});
