import type { Frame, Page } from "@playwright/test";

import { createClerkClient } from "@clerk/backend";
import { createDb, getDatabaseUrl } from "@skateshop/db";
import {
  addProductImage,
  type ProductInput,
  saveProduct,
} from "@skateshop/db/catalog";
import {
  getCheckoutStore,
  getOrderBySession,
  listCheckoutVariants,
} from "@skateshop/db/checkout";
import {
  claimStripeAccount,
  setCanAcceptPayments,
} from "@skateshop/db/dashboard";
import {
  saveStoreNavigation,
  type StoreNavigationInput,
} from "@skateshop/db/navigation";
import { placeholderOwnerId, seed } from "@skateshop/db/seed";
import {
  addShippingRate,
  listShippingRates,
  removeShippingRate,
} from "@skateshop/db/shipping";
import { getStoreBySlug, getStoreProduct } from "@skateshop/db/storefront";
import { ensureUser } from "@skateshop/db/users";
import { env as e2eEnv } from "@skateshop/env/e2e";
import { randomInt } from "node:crypto";
import { Stripe } from "stripe";

export function getE2ePort() {
  return e2eEnv.E2E_PORT ?? 3100;
}

export function getStoreSubdomainUrl(slug: string, path = "") {
  return `http://${slug}.localhost:${getE2ePort()}${path}`;
}

export function getPlatformUrl(path = "") {
  return `http://localhost:${getE2ePort()}${path}`;
}

function createE2eDb() {
  return createDb(getDatabaseUrl());
}

export function createE2eStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set.");
  return new Stripe(key);
}

export async function findActiveConnectedAccount(
  stripe: Stripe,
  country: string,
) {
  const pinned = e2eEnv.E2E_STRIPE_ACCOUNT_ID;
  if (pinned) return pinned;

  const expectedCountry = country.toUpperCase();
  for await (const item of stripe.v2.core.accounts.list({ limit: 20 })) {
    const account = await stripe.v2.core.accounts.retrieve(item.id, {
      include: ["configuration.merchant", "identity"],
    });
    const isActive =
      !account.closed &&
      account.configuration?.merchant?.capabilities?.card_payments?.status ===
        "active";
    if (isActive && account.identity?.country === expectedCountry) {
      return account.id;
    }
  }

  throw new Error(
    `No active ${expectedCountry} connected account found in the Stripe sandbox. Set E2E_STRIPE_ACCOUNT_ID or onboard a test account with card_payments active.`,
  );
}

export async function createStoreWithProduct(
  slug: string,
  ownerId: string,
  locales: string[],
) {
  const db = createE2eDb();
  try {
    await ensureUser(db, ownerId);
    await db.$client.query(
      "delete from skateshop.orders where store_id in (select id from skateshop.stores where slug = $1)",
      [slug],
    );
    await db.$client.query("delete from skateshop.stores where slug = $1", [
      slug,
    ]);
    const result = await db.$client.query<{ id: string }>(
      `insert into skateshop.stores (slug, name, owner_id, locales)
       values ($1, 'Translation Test', $2, $3) returning id`,
      [slug, ownerId, locales],
    );
    const [store] = result.rows;
    if (!store) throw new Error(`Could not create the ${slug} store.`);
    const product = await saveProduct(db, store.id, null, {
      status: "active",
      locale: "en",
      name: "Curb Wax",
      description: "A hard wax bar that makes ledges and curbs slide.",
      slug: "curb-wax",
      variants: [
        { name: "Original", sku: null, price: 800, inventory: 20 },
        { name: "Coconut", sku: null, price: 900, inventory: 12 },
      ],
    });
    if (!product.productId) throw new Error("Could not create a product.");
    return { storeId: store.id, productId: product.productId };
  } finally {
    await db.$client.end();
  }
}

export async function addStoreProduct(storeId: string, input: ProductInput) {
  const db = createE2eDb();
  try {
    const product = await saveProduct(db, storeId, null, input);
    if (!product.productId) throw new Error("Could not create a product.");
    return product.productId;
  } finally {
    await db.$client.end();
  }
}

export async function addProductImages(
  storeId: string,
  productId: string,
  urls: string[],
) {
  const db = createE2eDb();
  try {
    for (const url of urls) {
      await addProductImage(db, storeId, productId, {
        key: `e2e/${productId}/${url}`,
        url,
        width: 1200,
        height: 1200,
      });
    }
  } finally {
    await db.$client.end();
  }
}

export async function getProductStatus(productId: string) {
  const db = createE2eDb();
  try {
    const result = await db.$client.query<{ status: string }>(
      "select status from skateshop.products where id = $1",
      [productId],
    );
    return result.rows[0]?.status;
  } finally {
    await db.$client.end();
  }
}

export async function createStoreWithoutPayments(
  slug: string,
  storeId: string,
  ownerId: string,
) {
  const db = createE2eDb();
  try {
    await ensureUser(db, ownerId);
    await db.$client.query("delete from skateshop.stores where slug = $1", [
      slug,
    ]);
    await db.$client.query(
      `insert into skateshop.stores (id, slug, name, owner_id, country, currency)
       values ($1, $2, 'Payments Setup Test', $3, 'us', 'usd')`,
      [storeId, slug, ownerId],
    );
  } finally {
    await db.$client.end();
  }
}

export async function removeStore(slug: string) {
  const db = createE2eDb();
  try {
    await db.$client.query(
      "delete from skateshop.orders where store_id in (select id from skateshop.stores where slug = $1)",
      [slug],
    );
    await db.$client.query("delete from skateshop.stores where slug = $1", [
      slug,
    ]);
  } finally {
    await db.$client.end();
  }
}

export async function setStoreNavigation(
  storeId: string,
  input: StoreNavigationInput,
) {
  const db = createE2eDb();
  try {
    const result = await saveStoreNavigation(db, storeId, input);
    if (result.error) throw new Error(`Navigation not saved: ${result.error}`);
  } finally {
    await db.$client.end();
  }
}

export async function seedDemoStores() {
  const db = createE2eDb();
  try {
    await seed(db, placeholderOwnerId, { isMinimal: true });
  } finally {
    await db.$client.end();
  }
}

export async function setDemoStoreOwner(slug: string, ownerId: string) {
  const db = createE2eDb();
  try {
    await ensureUser(db, ownerId);
    const result = await db.$client.query<{
      productId: string;
      productSlug: string;
    }>(
      `with store as (
         update skateshop.stores set owner_id = $1 where slug = $2
         returning id, default_locale
       )
       select t.product_id as "productId", t.slug as "productSlug"
       from store
       join skateshop.product_translations t
         on t.store_id = store.id and t.locale = store.default_locale
       limit 1`,
      [ownerId, slug],
    );
    const [store] = result.rows;
    if (!store) throw new Error(`Seeded ${slug} store was not found.`);
    return store;
  } finally {
    await db.$client.end();
  }
}

export async function getDemoStoreProduct(slug: string) {
  const db = createE2eDb();
  try {
    const result = await db.$client.query<{
      storeId: string;
      productId: string;
      productName: string;
    }>(
      `select s.id as "storeId", t.product_id as "productId", t.name as "productName"
       from skateshop.stores s
       join skateshop.product_translations t
         on t.store_id = s.id and t.locale = s.default_locale
       where s.slug = $1
       order by t.name
       limit 1`,
      [slug],
    );
    const [row] = result.rows;
    if (!row) throw new Error(`Seeded ${slug} store has no products.`);
    return row;
  } finally {
    await db.$client.end();
  }
}

export async function createSingleLanguageStore() {
  const slug = `solo-${Date.now().toString(36)}`;
  const db = createE2eDb();
  try {
    await ensureUser(db, placeholderOwnerId);
    await db.$client.query(
      `insert into skateshop.stores (slug, name, owner_id, default_locale, locales)
       values ($1, 'Solo Skate', $2, 'en', '{en}')`,
      [slug, placeholderOwnerId],
    );
    return slug;
  } finally {
    await db.$client.end();
  }
}

export async function connectDemoStore() {
  const db = createE2eDb();
  const stripe = createE2eStripe();
  try {
    const store = await getStoreBySlug(db, "kickflip");
    if (!store) throw new Error("Seeded kickflip store was not found.");

    const checkoutStore = await getCheckoutStore(db, store.id);
    if (!checkoutStore) throw new Error("Seeded checkout store was not found.");

    const stripeAccountId = await findActiveConnectedAccount(
      stripe,
      checkoutStore.country,
    );
    await claimStripeAccount(
      db,
      { ...checkoutStore, id: store.id },
      stripeAccountId,
    );
    await setCanAcceptPayments(db, stripeAccountId, true);
    await db.$client.query(
      "delete from skateshop.rate_limits where key like $1",
      [`checkout:${store.id}:%`],
    );

    const classicDeck = await getStoreProduct(db, store, "en", "classic-deck");
    if (!classicDeck) throw new Error("Seeded classic-deck product not found.");

    return {
      storeId: store.id,
      defaultLocale: store.defaultLocale,
      stripeAccountId,
      variants: classicDeck.variants,
    };
  } finally {
    await db.$client.end();
  }
}

export async function setDemoStorePayments(
  slug: string,
  canAcceptPayments: boolean,
) {
  const db = createE2eDb();
  try {
    await db.$client.query(
      `update skateshop.stores
       set can_accept_payments = $2,
         stripe_account_id = case when $2 then 'acct_e2e_' || slug end
       where slug = $1`,
      [slug, canAcceptPayments],
    );
  } finally {
    await db.$client.end();
  }
}

export async function setAccountCanAcceptPayments(
  stripeAccountId: string,
  canAcceptPayments: boolean,
) {
  const db = createE2eDb();
  try {
    await setCanAcceptPayments(db, stripeAccountId, canAcceptPayments);
  } finally {
    await db.$client.end();
  }
}

export async function deliverSignedAccountWebhook(
  stripe: Stripe,
  accountId: string,
) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET is not set.");

  const payload = JSON.stringify({
    id: `evt_e2e_${Date.now()}`,
    object: "v2.core.event",
    type: "v2.core.account[configuration.merchant].capability_status_updated",
    created: new Date().toISOString(),
    livemode: false,
    related_object: {
      id: accountId,
      type: "v2.core.account",
      url: `/v2/core/accounts/${accountId}`,
    },
  });
  const signature = stripe.webhooks.generateTestHeaderString({
    payload,
    secret,
  });

  const response = await fetch(getPlatformUrl("/api/webhooks/stripe"), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "stripe-signature": signature,
    },
    body: payload,
  });
  if (response.status !== 204) {
    throw new Error(
      `Account webhook returned ${response.status}: ${await response.text()}`,
    );
  }
}

export async function setShippingRates(
  slug: string,
  rates: {
    name: string;
    amount: number;
    kind?: "delivery" | "pickup";
    translations?: Record<string, string>;
  }[],
) {
  const db = createE2eDb();
  try {
    const store = await getStoreBySlug(db, slug);
    if (!store) throw new Error(`Store ${slug} not found.`);
    for (const rate of await listShippingRates(db, store.id)) {
      await removeShippingRate(db, store.id, rate.id);
    }
    for (const rate of rates) await addShippingRate(db, store.id, rate);
  } finally {
    await db.$client.end();
  }
}

export async function getVariantInventory(
  store: { id: string; defaultLocale: string },
  variantId: string,
) {
  const db = createE2eDb();
  try {
    const [variant] = await listCheckoutVariants(
      db,
      store,
      store.defaultLocale,
      [variantId],
    );
    if (!variant) throw new Error(`Variant ${variantId} not found.`);
    return variant.inventory;
  } finally {
    await db.$client.end();
  }
}

export async function getStoreVariants(storeId: string) {
  const db = createE2eDb();
  try {
    const result = await db.$client.query<{
      id: string;
      name: string;
      sku: string | null;
      price: number;
      inventory: number;
    }>(
      "select id, name, sku, price, inventory from skateshop.variants where store_id = $1 order by position",
      [storeId],
    );
    return result.rows;
  } finally {
    await db.$client.end();
  }
}

export async function getProductVariants(storeId: string, productSlug: string) {
  const db = createE2eDb();
  try {
    const result = await db.$client.query<{ id: string; inventory: number }>(
      `select v.id, v.inventory
       from skateshop.variants v
       join skateshop.product_translations t
         on t.product_id = v.product_id and t.store_id = v.store_id
       where v.store_id = $1 and t.slug = $2
       order by v.position`,
      [storeId, productSlug],
    );
    return result.rows;
  } finally {
    await db.$client.end();
  }
}

export async function setVariantInventory(
  variantId: string,
  inventory: number,
) {
  const db = createE2eDb();
  try {
    await db.$client.query(
      "update skateshop.variants set inventory = $2 where id = $1",
      [variantId, inventory],
    );
  } finally {
    await db.$client.end();
  }
}

export async function getLatestOrderForStore(storeId: string) {
  const db = createE2eDb();
  try {
    const result = await db.$client.query<{
      id: string;
      status: string;
      stripeAccountId: string;
      stripeCheckoutSessionId: string;
      stripePaymentIntentId: string | null;
      paidAt: Date | null;
    }>(
      `select id, status, stripe_account_id as "stripeAccountId", stripe_checkout_session_id as "stripeCheckoutSessionId", stripe_payment_intent_id as "stripePaymentIntentId", paid_at as "paidAt"
       from skateshop.orders
       where store_id = $1
       order by created_at desc
       limit 1`,
      [storeId],
    );
    return result.rows[0] ?? null;
  } finally {
    await db.$client.end();
  }
}

export async function getOrderDetails(storeId: string, sessionId: string) {
  const db = createE2eDb();
  try {
    const summary = await getOrderBySession(db, storeId, sessionId);
    const meta = await db.$client.query<{
      stripePaymentIntentId: string | null;
      paidAt: Date | null;
    }>(
      `select stripe_payment_intent_id as "stripePaymentIntentId", paid_at as "paidAt"
       from skateshop.orders
       where store_id = $1 and stripe_checkout_session_id = $2
       limit 1`,
      [storeId, sessionId],
    );
    const row = meta.rows[0];
    if (!summary || !row) return null;
    return { ...summary, ...row };
  } finally {
    await db.$client.end();
  }
}

export async function getHreflangMap(page: Page) {
  return page
    .locator('head link[rel="alternate"][hreflang]')
    .evaluateAll((links) =>
      Object.fromEntries(
        links.map((link) => [
          link.getAttribute("hreflang") ?? "",
          link.getAttribute("href") ?? "",
        ]),
      ),
    );
}

export async function deliverSignedConnectWebhook(
  stripe: Stripe,
  options: {
    accountId: string;
    sessionId: string;
    type: "checkout.session.completed" | "checkout.session.expired";
  },
) {
  const secret = process.env.STRIPE_CONNECT_WEBHOOK_SECRET;
  if (!secret) throw new Error("STRIPE_CONNECT_WEBHOOK_SECRET is not set.");

  const payload = JSON.stringify({
    id: `evt_e2e_${Date.now()}`,
    object: "event",
    api_version: "2026-03-25.dahlia",
    created: Math.floor(Date.now() / 1000),
    type: options.type,
    account: options.accountId,
    livemode: false,
    data: {
      object: {
        id: options.sessionId,
        object: "checkout.session",
      },
    },
  });
  const signature = stripe.webhooks.generateTestHeaderString({
    payload,
    secret,
  });

  const response = await fetch(getPlatformUrl("/api/webhooks/stripe/connect"), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "stripe-signature": signature,
    },
    body: payload,
  });
  if (response.status !== 204) {
    throw new Error(
      `Webhook ${options.type} returned ${response.status}: ${await response.text()}`,
    );
  }
}

const ownerEmail = "skateshop-e2e+clerk_test@example.com";

function createE2eClerk() {
  return createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
}

export async function getOwnerId() {
  const clerk = createE2eClerk();
  const { data: users } = await clerk.users.getUserList({
    emailAddress: [ownerEmail],
  });
  const owner =
    users[0] ??
    (await clerk.users.createUser({
      emailAddress: [ownerEmail],
      skipPasswordRequirement: true,
    }));
  return owner.id;
}

export async function signInAsOwner(page: Page, ownerId: string) {
  const { token } = await createE2eClerk().signInTokens.createSignInToken({
    userId: ownerId,
    expiresInSeconds: 300,
  });
  await page.goto(getPlatformUrl(`/sign-in?__clerk_ticket=${token}`));
  await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"));
}

async function findStripePaymentFrame(page: Page): Promise<Frame> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    for (const frame of page.frames()) {
      const email = frame.getByRole("textbox", { name: "Email" });
      if (await email.isVisible().catch(() => false)) {
        return frame;
      }
    }
    await page.waitForTimeout(250);
  }
  throw new Error("Timed out waiting for Stripe Checkout payment form.");
}

export async function fillStripeCheckout(page: Page, email: string) {
  await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//, {
    timeout: 30_000,
  });

  const frame = await findStripePaymentFrame(page);

  await frame.getByRole("textbox", { name: "Email" }).fill(email);
  await frame.getByRole("textbox", { name: "Full name" }).fill("Alex Rivera");

  const addressInput = frame.getByRole("combobox", { name: "Address" });
  await addressInput.fill("185 Berry St");

  const manualButton = frame.getByRole("button", {
    name: /enter address manually/i,
  });
  const city = frame.getByPlaceholder("City");
  await Promise.race([
    manualButton.waitFor({ state: "visible", timeout: 5_000 }).catch(() => {}),
    city.waitFor({ state: "visible", timeout: 5_000 }).catch(() => {}),
  ]);
  if (await manualButton.isVisible().catch(() => false)) {
    await manualButton.click();
  }

  await city.waitFor({ state: "visible", timeout: 5_000 });
  await city.fill("San Francisco");

  const stateSelect = frame
    .locator("select")
    .filter({ has: frame.locator('option[value="CA"]') })
    .first();
  await stateSelect.waitFor({ state: "visible", timeout: 5_000 });
  await stateSelect.selectOption("CA");

  const zip = frame.getByPlaceholder("ZIP code");
  await zip.waitFor({ state: "visible", timeout: 5_000 });
  await zip.fill("94107");

  const cardNumber = frame.getByRole("textbox", { name: "Card number" });
  const completeOrder = frame.getByRole("button", { name: "Complete order" });
  await Promise.race([
    cardNumber.waitFor({ state: "visible", timeout: 15_000 }),
    completeOrder.waitFor({ state: "visible", timeout: 15_000 }),
  ]);
  if (await completeOrder.isVisible()) return;
  await cardNumber.fill("4242424242424242");
  await frame.getByRole("textbox", { name: /Expiration/i }).fill("1234");
  await frame.getByRole("textbox", { name: /Security code/i }).fill("424");
}

export async function payStripeCheckout(page: Page) {
  const frame = await findStripePaymentFrame(page);
  await frame.getByRole("button", { name: /^(Pay|Complete order)$/ }).click();
}

export async function completeStripeCheckout(page: Page, email: string) {
  await fillStripeCheckout(page, email);
  await payStripeCheckout(page);
}

export async function getOrderDiscount(storeId: string, sessionId: string) {
  const db = createE2eDb();
  try {
    const result = await db.$client.query<{
      id: string;
      status: string;
      subtotal: number;
      total: number;
      shippingTotal: number;
      discountCode: string | null;
      discountTotal: number;
      discountCodeId: string | null;
    }>(
      `select id, status, subtotal, total, shipping_total as "shippingTotal", discount_code as "discountCode", discount_total as "discountTotal", discount_code_id as "discountCodeId"
       from skateshop.orders
       where store_id = $1 and stripe_checkout_session_id = $2`,
      [storeId, sessionId],
    );
    return result.rows[0] ?? null;
  } finally {
    await db.$client.end();
  }
}

export async function insertPaidOrders(
  storeId: string,
  stripeAccountId: string,
  paidAt: Date[],
) {
  const db = createE2eDb();
  try {
    const result = await db.$client.query<{ id: string }>(
      `insert into skateshop.orders
         (store_id, status, email, locale, currency, subtotal, total, stripe_account_id, stripe_checkout_session_id, paid_at, created_at)
       select $1, 'paid', 'e2e-orders@example.com', 'en', 'usd', 2500, 2500, $2, 'cs_e2e_' || gen_random_uuid(), paid_at, paid_at
       from unnest($3::timestamptz[]) as paid_at
       returning id`,
      [storeId, stripeAccountId, paidAt],
    );
    return result.rows.map((row) => row.id);
  } finally {
    await db.$client.end();
  }
}

export async function getDiscountCodeRow(storeId: string, code: string) {
  const db = createE2eDb();
  try {
    const result = await db.$client.query<{
      id: string;
      stripeAccountId: string;
      stripeCouponId: string;
      stripePromotionCodeId: string;
      deletedAt: Date | null;
    }>(
      `select id, stripe_account_id as "stripeAccountId", stripe_coupon_id as "stripeCouponId", stripe_promotion_code_id as "stripePromotionCodeId", deleted_at as "deletedAt"
       from skateshop.discount_codes
       where store_id = $1 and code = $2
       order by created_at desc
       limit 1`,
      [storeId, code],
    );
    return result.rows[0] ?? null;
  } finally {
    await db.$client.end();
  }
}

export async function removeStripeDiscounts(storeId: string, prefix: string) {
  const db = createE2eDb();
  const stripe = createE2eStripe();
  try {
    const result = await db.$client.query<{
      stripeAccountId: string;
      stripeCouponId: string;
    }>(
      `select stripe_account_id as "stripeAccountId", stripe_coupon_id as "stripeCouponId"
       from skateshop.discount_codes
       where store_id = $1 and code like $2`,
      [storeId, `${prefix}%`],
    );
    for (const row of result.rows) {
      await stripe.coupons
        .del(row.stripeCouponId, {}, { stripeAccount: row.stripeAccountId })
        .catch(() => null);
    }
  } finally {
    await db.$client.end();
  }
}

export async function deleteOrders(orderIds: string[]) {
  const db = createE2eDb();
  try {
    await db.$client.query(
      "delete from skateshop.orders where id = any($1::uuid[])",
      [orderIds],
    );
  } finally {
    await db.$client.end();
  }
}

export async function insertOrderForVariant(
  storeId: string,
  productId: string,
  variantName: string,
) {
  const db = createE2eDb();
  try {
    await db.$client.query(
      `with variant as (
         select id from skateshop.variants
         where product_id = $2 and store_id = $1 and name = $3
       ), new_order as (
         insert into skateshop.orders
           (store_id, status, email, locale, currency, subtotal, total, stripe_account_id, stripe_checkout_session_id, paid_at)
         values ($1, 'paid', 'e2e-options@example.com', 'en', 'usd', 800, 800, 'acct_e2e', 'cs_e2e_' || gen_random_uuid(), now())
         returning id
       )
       insert into skateshop.order_items
         (order_id, store_id, variant_id, product_name, variant_name, unit_price, quantity)
       select new_order.id, $1, variant.id, 'Curb Wax', $3, 800, 1
       from new_order, variant`,
      [storeId, productId, variantName],
    );
  } finally {
    await db.$client.end();
  }
}

export async function setUpStripeTax(stripeAccountId: string) {
  const stripe = createE2eStripe();
  const options = { stripeAccount: stripeAccountId };
  await stripe.tax.settings.update(
    {
      head_office: {
        address: {
          country: "US",
          state: "CA",
          city: "San Francisco",
          line1: "185 Berry St",
          postal_code: "94107",
        },
      },
    },
    options,
  );
  const active = await stripe.tax.registrations.list(
    { status: "active", limit: 100 },
    options,
  );
  const isRegistered = active.data.some(
    (registration) =>
      registration.country === "US" &&
      registration.country_options.us?.state === "CA",
  );
  if (!isRegistered) {
    await stripe.tax.registrations.create(
      {
        country: "US",
        country_options: { us: { state: "CA", type: "state_sales_tax" } },
        active_from: "now",
      },
      options,
    );
  }
}

export async function getOrderTax(storeId: string, sessionId: string) {
  const db = createE2eDb();
  try {
    const result = await db.$client.query<{
      id: string;
      status: string;
      subtotal: number;
      total: number;
      shippingTotal: number;
      taxTotal: number;
    }>(
      `select id, status, subtotal, total, shipping_total as "shippingTotal", tax_total as "taxTotal"
       from skateshop.orders
       where store_id = $1 and stripe_checkout_session_id = $2`,
      [storeId, sessionId],
    );
    return result.rows[0] ?? null;
  } finally {
    await db.$client.end();
  }
}

export async function setStoreTax(storeId: string, isTaxEnabled: boolean) {
  const db = createE2eDb();
  try {
    await db.$client.query(
      "update skateshop.stores set is_tax_enabled = $2 where id = $1",
      [storeId, isTaxEnabled],
    );
  } finally {
    await db.$client.end();
  }
}

export async function getGiftCardEmail(storeId: string, sessionId: string) {
  const db = createE2eDb();
  try {
    const result = await db.$client.query<{
      emailId: string;
      sentAt: Date | null;
      recipientEmail: string;
    }>(
      `select e.id as "emailId", e.sent_at as "sentAt", c.recipient_email as "recipientEmail"
       from skateshop.orders o
       join skateshop.gift_cards c on c.order_id = o.id and c.store_id = o.store_id
       join skateshop.order_emails e on e.order_id = o.id and e.store_id = o.store_id and e.kind = 'gift_card'
       where o.store_id = $1 and o.stripe_checkout_session_id = $2`,
      [storeId, sessionId],
    );
    return result.rows[0] ?? null;
  } finally {
    await db.$client.end();
  }
}

export async function getGiftCardByCode(storeId: string, code: string) {
  const db = createE2eDb();
  try {
    const card = await db.$client.query<{
      id: string;
      balance: number;
      initialAmount: number;
    }>(
      `select id, balance, initial_amount as "initialAmount"
       from skateshop.gift_cards where store_id = $1 and code = $2`,
      [storeId, code],
    );
    const [row] = card.rows;
    if (!row) return null;
    const ledger = await db.$client.query<{ kind: string; amount: number }>(
      `select kind, amount from skateshop.gift_card_transactions
       where gift_card_id = $1 order by created_at, id`,
      [row.id],
    );
    return { ...row, ledger: ledger.rows };
  } finally {
    await db.$client.end();
  }
}

export async function getOrderGiftCardTotals(
  storeId: string,
  sessionId: string,
) {
  const db = createE2eDb();
  try {
    const result = await db.$client.query<{
      status: string;
      subtotal: number;
      shippingTotal: number;
      discountTotal: number;
      giftCardTotal: number;
      total: number;
    }>(
      `select status, subtotal, shipping_total as "shippingTotal", discount_total as "discountTotal", gift_card_total as "giftCardTotal", total
       from skateshop.orders where store_id = $1 and stripe_checkout_session_id = $2`,
      [storeId, sessionId],
    );
    return result.rows[0] ?? null;
  } finally {
    await db.$client.end();
  }
}

export async function issueGiftCard(storeId: string, amount: number) {
  const db = createE2eDb();
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const code = Array.from({ length: 4 }, () =>
    Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join(
      "",
    ),
  ).join("-");
  try {
    const result = await db.$client.query<{ id: string }>(
      `insert into skateshop.gift_cards
         (store_id, code, currency, initial_amount, balance, locale, activated_at)
       select $1, $2, currency, $3, $3, 'en', now() from skateshop.stores where id = $1
       returning id`,
      [storeId, code, amount],
    );
    const [card] = result.rows;
    if (!card) throw new Error("Could not issue a gift card.");
    await db.$client.query(
      `insert into skateshop.gift_card_transactions (gift_card_id, store_id, kind, amount)
       values ($1, $2, 'issued', $3)`,
      [card.id, storeId, amount],
    );
    return code;
  } finally {
    await db.$client.end();
  }
}

export async function getOrderTaxRecord(storeId: string, sessionId: string) {
  const db = createE2eDb();
  try {
    const result = await db.$client.query<{
      status: string;
      subtotal: number;
      shippingTotal: number;
      taxTotal: number;
      giftCardTotal: number;
      total: number;
      paymentIntentId: string | null;
      taxTransactionId: string | null;
      taxReversedAmount: number;
      shippingAddress: { postalCode: string } | null;
    }>(
      `select status, subtotal, shipping_total as "shippingTotal", tax_total as "taxTotal",
         gift_card_total as "giftCardTotal", total,
         stripe_payment_intent_id as "paymentIntentId",
         stripe_tax_transaction_id as "taxTransactionId",
         tax_reversed_amount as "taxReversedAmount",
         shipping_address as "shippingAddress"
       from skateshop.orders
       where store_id = $1 and stripe_checkout_session_id = $2`,
      [storeId, sessionId],
    );
    return result.rows[0] ?? null;
  } finally {
    await db.$client.end();
  }
}

export async function addStoreMember(
  slug: string,
  userId: string,
  role: "admin" | "staff",
) {
  const db = createE2eDb();
  try {
    await ensureUser(db, userId);
    await db.$client.query(
      `insert into skateshop.store_members (store_id, user_id, role)
       select id, $2, $3 from skateshop.stores where slug = $1
       on conflict (store_id, user_id) do update set role = excluded.role`,
      [slug, userId, role],
    );
  } finally {
    await db.$client.end();
  }
}

export async function clearStoreTeam(slug: string) {
  const db = createE2eDb();
  try {
    for (const table of ["store_members", "store_invites"]) {
      await db.$client.query(
        `delete from skateshop.${table} where store_id in (select id from skateshop.stores where slug = $1)`,
        [slug],
      );
    }
  } finally {
    await db.$client.end();
  }
}

export async function getStoreAccessState(slug: string) {
  const db = createE2eDb();
  try {
    const result = await db.$client.query<{
      storeId: string;
      ownerId: string;
      isArchived: boolean;
      apiKeyNames: string[];
      domains: string[];
      inviteEmails: string[];
    }>(
      `select s.id as "storeId", s.owner_id as "ownerId",
         s.archived_at is not null as "isArchived",
         coalesce((select array_agg(name) from skateshop.api_keys where store_id = s.id), '{}') as "apiKeyNames",
         coalesce((select array_agg(hostname) from skateshop.store_domains where store_id = s.id), '{}') as "domains",
         coalesce((select array_agg(email) from skateshop.store_invites where store_id = s.id), '{}') as "inviteEmails"
       from skateshop.stores s where s.slug = $1`,
      [slug],
    );
    const [state] = result.rows;
    if (!state) throw new Error(`Store ${slug} was not found.`);
    return state;
  } finally {
    await db.$client.end();
  }
}

export async function getOrderNoteAuthors(orderId: string) {
  const db = createE2eDb();
  try {
    const result = await db.$client.query<{ userId: string; body: string }>(
      `select user_id as "userId", body from skateshop.order_events
       where order_id = $1 and kind = 'note' order by created_at`,
      [orderId],
    );
    return result.rows;
  } finally {
    await db.$client.end();
  }
}
