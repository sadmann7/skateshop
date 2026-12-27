import { expect, type Page, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";
import { saveProduct } from "@skateshop/db/catalog";
import { placeholderOwnerId } from "@skateshop/db/seed";
import { addShippingRate } from "@skateshop/db/shipping";
import { ensureUser } from "@skateshop/db/users";

import { getE2ePort, getPlatformUrl, removeStore } from "./helpers";
import {
  type BoxMetrics,
  createStreamHoldProxy,
  diffBox,
  installClsObserver,
  measureBoxes,
  readCls,
  resetCls,
  type StreamHoldProxy,
  waitForLayoutStable,
} from "./skeleton-measure";

const maxPxShift = 2;
const maxCls = 0.005;
// A failed test restarts the worker and seeds again, and the app still caches the first store by slug.
const storeSlug = `skeletons-storefront-${process.env.TEST_WORKER_INDEX}`;

const matrix = [
  { width: 390, theme: "light" as const },
  { width: 390, theme: "dark" as const },
  { width: 1280, theme: "light" as const },
  { width: 1280, theme: "dark" as const },
];

interface FixtureRefs {
  sessionId: string;
  statusToken: string;
}

async function seedFixtureStore(): Promise<FixtureRefs> {
  const db = createDb(getDatabaseUrl());
  try {
    await ensureUser(db, placeholderOwnerId);
    await db.$client.query(
      "delete from skateshop.orders where store_id in (select id from skateshop.stores where slug like 'skeletons-storefront-%')",
    );
    await db.$client.query(
      "delete from skateshop.stores where slug like 'skeletons-storefront-%'",
    );

    const storeRes = await db.$client.query<{ id: string }>(
      `insert into skateshop.stores
         (slug, name, description, owner_id, country, currency, default_locale, locales, can_accept_payments, stripe_account_id, cart_behavior)
       values ($1, 'Skeletons Supply', 'Decks, wheels and hardware for street skating.', $2, 'us', 'usd', 'en', '{en}', true, 'acct_skeletons_e2e', 'sheet')
       returning id`,
      [storeSlug, placeholderOwnerId],
    );
    const storeId = storeRes.rows[0]!.id;

    const fixtureProducts = [
      {
        name: "Pro Deck",
        slug: "pro-deck",
        description:
          "Seven-ply maple with a steeper kick for technical street.",
        variants: [
          { name: '8.0"', sku: null, price: 6999, inventory: 12 },
          { name: '8.25"', sku: null, price: 6999, inventory: 10 },
        ],
      },
      {
        name: "Classic Deck",
        slug: "classic-deck",
        description: "Seven-ply maple with a medium concave.",
        variants: [
          { name: '8.0"', sku: null, price: 5999, inventory: 12 },
          { name: '8.25"', sku: null, price: 5999, inventory: 8 },
        ],
      },
      {
        name: "Street Wheels 52mm",
        slug: "street-wheels-52mm",
        description: "Hard urethane wheels for ledges and flatground.",
        variants: [{ name: "52mm", sku: null, price: 3899, inventory: 15 }],
      },
      {
        name: "Cruiser Wheels 60mm",
        slug: "cruiser-wheels-60mm",
        description: "Soft cruiser wheels for rough pavement.",
        variants: [{ name: "60mm", sku: null, price: 4299, inventory: 15 }],
      },
      {
        name: "Park Wheels 56mm",
        slug: "park-wheels-56mm",
        description: "Conical wheels built for bowls and transitions.",
        variants: [{ name: "56mm", sku: null, price: 4099, inventory: 15 }],
      },
      {
        name: "Standard Trucks",
        slug: "standard-trucks",
        description: "Cast aluminum trucks with responsive bushings.",
        variants: [
          { name: "139", sku: null, price: 5499, inventory: 12 },
          { name: "149", sku: null, price: 5499, inventory: 10 },
        ],
      },
      {
        name: "Hollow Trucks",
        slug: "hollow-trucks",
        description: "Hollow kingpin and axle for lighter pop.",
        variants: [{ name: "139", sku: null, price: 6499, inventory: 12 }],
      },
      {
        name: "Skate Tool",
        slug: "skate-tool",
        description: "All-in-one T-tool for axle, kingpin and hardware.",
        variants: [{ name: "Standard", sku: null, price: 1499, inventory: 20 }],
      },
      {
        name: "Hardware Set",
        slug: "hardware-set",
        description: "Eight 7/8 inch bolts and locknuts.",
        variants: [{ name: '7/8"', sku: null, price: 699, inventory: 30 }],
      },
      {
        name: "Grip Tape",
        slug: "grip-tape",
        description: "Perforated sheet for bubble-free application.",
        variants: [{ name: "9 x 33", sku: null, price: 1199, inventory: 25 }],
      },
    ];

    const productIds: string[] = [];
    for (const product of fixtureProducts) {
      const saved = await saveProduct(db, storeId, null, {
        status: "active",
        locale: "en",
        ...product,
      });
      if (saved.productId) productIds.push(saved.productId);
    }

    const colRes = await db.$client.query<{ id: string }>(
      "insert into skateshop.collections (store_id, position) values ($1, 0) returning id",
      [storeId],
    );
    const collectionId = colRes.rows[0]!.id;
    await db.$client.query(
      "insert into skateshop.collection_translations (collection_id, store_id, locale, name, slug, description) values ($1, $2, 'en', 'Hardware', 'hardware', 'Essential hardware for every setup.')",
      [collectionId, storeId],
    );
    for (const [position, productId] of productIds.slice(0, 6).entries()) {
      await db.$client.query(
        "insert into skateshop.product_collections (product_id, collection_id, store_id, position) values ($1, $2, $3, $4)",
        [productId, collectionId, storeId, position],
      );
    }

    await addShippingRate(db, storeId, {
      name: "Local pickup",
      amount: 0,
      kind: "pickup",
    });
    await addShippingRate(db, storeId, {
      name: "Standard (5–7 days)",
      amount: 599,
    });
    await addShippingRate(db, storeId, {
      name: "Express (1–2 days)",
      amount: 1899,
    });

    await db.$client.query(
      `insert into skateshop.discount_codes
         (store_id, code, kind, percent_off, currency, stripe_account_id, stripe_coupon_id, stripe_promotion_code_id)
       values ($1, 'WELCOME10', 'percent', 10, 'usd', 'acct_skeletons_e2e', 'cpn_skeletons', 'promo_skeletons')`,
      [storeId],
    );

    const posts = [
      {
        title: "How to clean your bearings",
        slug: "how-to-clean-your-bearings",
        excerpt:
          "Gritty bearings slow you down. Ten minutes and a few tools bring them back.",
        author: "Sam Lee",
        tags: ["news"],
        daysAgo: 3,
      },
      {
        title: "The 22-inch cruiser is back",
        slug: "cruiser-is-back",
        excerpt:
          "Our smallest complete sold out in a week last spring. The restock is in, with softer wheels this time.",
        author: "Dre Williams",
        tags: ["drops"],
        daysAgo: 12,
      },
      {
        title: "Meet the Skeletons team",
        slug: "meet-the-team",
        excerpt:
          "Three skaters, one shop in Columbus. Here is who sets up your board and what we ride ourselves.",
        author: "Maya Ortiz",
        tags: ["team"],
        daysAgo: 24,
      },
    ];
    for (const post of posts) {
      const postRes = await db.$client.query<{ id: string }>(
        `insert into skateshop.store_posts
           (store_id, status, published_at, author_name, tags)
         values ($1, 'published', now() - ($2 || ' days')::interval, $3, $4)
         returning id`,
        [storeId, post.daysAgo, post.author, post.tags],
      );
      await db.$client.query(
        `insert into skateshop.store_post_translations
           (post_id, store_id, locale, title, slug, excerpt, body, cover_image_alt)
         values ($1, $2, 'en', $3, $4, $5, '<p>Post body.</p>', '')`,
        [postRes.rows[0]!.id, storeId, post.title, post.slug, post.excerpt],
      );
    }

    const sessionId = "cs_test_skeletons_order";
    const statusToken = "0123456789abcdef".repeat(4);
    const orderRes = await db.$client.query<{ id: string }>(
      `insert into skateshop.orders
         (store_id, status, email, locale, currency, subtotal, application_fee, total, stripe_account_id, stripe_checkout_session_id, shipping_total, shipping_rate_name, tracking_number, refunded_amount, discount_total, tax_total, status_token, paid_at, shipped_at, created_at)
       values ($1, 'fulfilled', 'buyer@example.com', 'en', 'usd', 6499, 0, 7098, 'acct_skeletons_e2e', $2, 599, 'Standard (5–7 days)', '1Z5R8W670322C53EF1', 0, 0, 0, $3, now() - interval '2 days', now() - interval '1 day', now() - interval '2 days')
       returning id`,
      [storeId, sessionId, statusToken],
    );
    const orderId = orderRes.rows[0]!.id;
    await db.$client.query(
      `insert into skateshop.order_items
         (order_id, store_id, product_name, variant_name, unit_price, quantity, refunded_quantity, restocked_quantity)
       values ($1, $2, 'Hollow Trucks', '139', 6499, 1, 0, 0)`,
      [orderId, storeId],
    );

    return { sessionId, statusToken };
  } finally {
    await db.$client.end();
  }
}

function assertBoxWithinTolerance(
  label: string,
  before: BoxMetrics | null,
  after: BoxMetrics | null,
) {
  expect(before, `${label} missing in skeleton`).not.toBeNull();
  expect(after, `${label} missing in loaded UI`).not.toBeNull();
  const delta = diffBox(before, after)!;
  expect(
    Math.abs(delta.dx),
    `${label} x shifted by ${delta.dx}px`,
  ).toBeLessThanOrEqual(maxPxShift);
  expect(
    Math.abs(delta.dy),
    `${label} y shifted by ${delta.dy}px`,
  ).toBeLessThanOrEqual(maxPxShift);
  expect(
    Math.abs(delta.dw),
    `${label} width changed by ${delta.dw}px`,
  ).toBeLessThanOrEqual(maxPxShift);
  expect(
    Math.abs(delta.dh),
    `${label} height changed by ${delta.dh}px`,
  ).toBeLessThanOrEqual(maxPxShift);
}

async function measureSsrSwap(
  page: Page,
  proxy: StreamHoldProxy,
  options: {
    urlPath: string;
    selectors: Record<string, string>;
    readySelector: string;
    setup?: (page: Page) => Promise<void>;
  },
) {
  if (options.setup) {
    await options.setup(page);
  }
  await installClsObserver(page);

  const hold = proxy.holdNextDocument();
  const navigation = page.goto(proxy.url(options.urlPath), {
    waitUntil: "load",
    timeout: 60_000,
  });

  await hold.shellFlushed;
  await page.locator("main").first().waitFor({ state: "attached" });
  await waitForLayoutStable(page);
  const before = await measureBoxes(page, options.selectors);

  await resetCls(page);
  hold.release();

  await navigation;
  await page.locator(options.readySelector).first().waitFor({
    state: "visible",
  });
  await waitForLayoutStable(page);
  const after = await measureBoxes(page, options.selectors);
  const cls = await readCls(page);

  return { before, after, cls };
}

let proxy: StreamHoldProxy;
let fixture: FixtureRefs;

test.beforeAll(async () => {
  proxy = await createStreamHoldProxy(getE2ePort());
  fixture = await seedFixtureStore();
});

test.afterAll(async () => {
  await proxy?.close();
  await removeStore(storeSlug);
});

test("store home and collection catalog fallbacks match the loaded catalog", async ({
  browser,
}) => {
  for (const { width, theme } of matrix) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      colorScheme: theme,
    });
    const page = await context.newPage();
    try {
      const home = await measureSsrSwap(page, proxy, {
        urlPath: `/s/${storeSlug}`,
        selectors: {
          main: "main",
          footer: "footer",
          catalogHeading: "#catalog-heading",
          catalogList: "main ul.grid",
          sortTrigger:
            'main [aria-label="Sort"], main div[aria-hidden="true"].inline-flex',
        },
        readySelector: 'main [role="combobox"][aria-label="Sort"]',
      });
      for (const [key, before] of Object.entries(home.before)) {
        assertBoxWithinTolerance(
          `home ${width}px ${theme} ${key}`,
          before,
          home.after[key] ?? null,
        );
      }
      expect(home.cls.score).toBeLessThanOrEqual(maxCls);

      const collection = await measureSsrSwap(page, proxy, {
        urlPath: `/s/${storeSlug}/collections/hardware`,
        selectors: {
          main: "main",
          footer: "footer",
          catalogHeading: "#catalog-heading",
          catalogList: "main ul.grid",
        },
        readySelector: "#catalog-heading",
      });
      for (const [key, before] of Object.entries(collection.before)) {
        assertBoxWithinTolerance(
          `collection ${width}px ${theme} ${key}`,
          before,
          collection.after[key] ?? null,
        );
      }
      expect(collection.cls.score).toBeLessThanOrEqual(maxCls);
    } finally {
      await context.close();
    }
  }
});

test("product page buy form and shipping skeletons match loaded UI", async ({
  browser,
}) => {
  for (const { width, theme } of matrix) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      colorScheme: theme,
    });
    const page = await context.newPage();
    try {
      const result = await measureSsrSwap(page, proxy, {
        urlPath: `/s/${storeSlug}/pro-deck`,
        selectors: {
          main: "main",
          footer: "footer",
          buyForm: "main form",
          addToCart: 'main form button[type="submit"], main form > button',
          shippingDetails: "main details",
        },
        readySelector: 'main form [role="radiogroup"]',
      });
      for (const [key, before] of Object.entries(result.before)) {
        assertBoxWithinTolerance(
          `product ${width}px ${theme} ${key}`,
          before,
          result.after[key] ?? null,
        );
      }
      expect(result.cls.score).toBeLessThanOrEqual(maxCls);
    } finally {
      await context.close();
    }
  }
});

test("product quick view skeleton matches loaded dialog", async ({
  browser,
}) => {
  for (const { width, theme } of matrix) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      colorScheme: theme,
    });
    const page = await context.newPage();
    try {
      await installClsObserver(page);
      let release!: () => void;
      const hold = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route("**/meta/product/*/quick-view", async (route) => {
        await hold;
        await route.continue();
      });

      await page.goto(getPlatformUrl(`/s/${storeSlug}`), { waitUntil: "load" });
      await page
        .getByRole("button", { name: /Choose options Pro Deck/i })
        .first()
        .click();

      const dialog = page.getByRole("dialog");
      await dialog.waitFor({ state: "visible" });
      await page.waitForTimeout(600);
      await waitForLayoutStable(page);

      const selectors = {
        dialog: '[role="dialog"]',
        title: '[role="dialog"] h2',
      };
      const before = await measureBoxes(page, selectors);
      await resetCls(page);

      release();
      await dialog
        .getByRole("button", { name: /Add to cart/i })
        .waitFor({ state: "visible" });
      await waitForLayoutStable(page);

      const after = await measureBoxes(page, selectors);
      const cls = await readCls(page);
      for (const [key, box] of Object.entries(before)) {
        assertBoxWithinTolerance(
          `quick-view ${width}px ${theme} ${key}`,
          box,
          after[key] ?? null,
        );
      }
      expect(cls.score).toBeLessThanOrEqual(maxCls);
    } finally {
      await context.close();
    }
  }
});

test("search dialog and search results page skeletons match loaded UI", async ({
  browser,
}) => {
  for (const { width, theme } of matrix) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      colorScheme: theme,
    });
    const page = await context.newPage();
    try {
      const searchPage = await measureSsrSwap(page, proxy, {
        urlPath: `/s/${storeSlug}/search?q=deck`,
        selectors: {
          main: "main",
          footer: "footer",
          heading: "main h1",
        },
        readySelector: "#catalog-heading",
      });
      for (const [key, before] of Object.entries(searchPage.before)) {
        assertBoxWithinTolerance(
          `search-page ${width}px ${theme} ${key}`,
          before,
          searchPage.after[key] ?? null,
        );
      }
      expect(searchPage.cls.score).toBeLessThanOrEqual(maxCls);

      let release!: () => void;
      const hold = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route("**/meta/search?*", async (route) => {
        const q = new URL(route.request().url()).searchParams.get("q") ?? "";
        if (q === "wheel") await hold;
        await route.continue();
      });

      await page.goto(getPlatformUrl(`/s/${storeSlug}`), { waitUntil: "load" });
      await page.getByRole("button", { name: "Search", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Search" });
      await dialog.getByRole("combobox").waitFor({ state: "visible" });
      await page.keyboard.type("wheel");
      await dialog
        .locator('[data-slot="search-skeleton"]')
        .first()
        .waitFor({ state: "visible" });
      await page.waitForTimeout(600);
      await waitForLayoutStable(page);

      const before = await measureBoxes(page, {
        dialog: '[role="dialog"]',
        list: '[role="dialog"] [role="listbox"]',
        firstRow: '[role="dialog"] [data-slot="search-skeleton"]',
      });
      await resetCls(page);
      release();
      await dialog
        .locator('[role="group"] [role="option"]')
        .nth(2)
        .waitFor({ state: "visible" });
      await waitForLayoutStable(page);

      const after = await measureBoxes(page, {
        dialog: '[role="dialog"]',
        list: '[role="dialog"] [role="listbox"]',
        firstRow: '[role="dialog"] [role="group"] [role="option"]',
      });
      const cls = await readCls(page);
      for (const [key, box] of Object.entries(before)) {
        assertBoxWithinTolerance(
          `search-dialog ${width}px ${theme} ${key}`,
          box,
          after[key] ?? null,
        );
      }
      expect(cls.score).toBeLessThanOrEqual(maxCls);
    } finally {
      await context.close();
    }
  }
});

test("cart page skeleton matches loaded cart with items", async ({
  browser,
}) => {
  for (const { width, theme } of matrix) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      colorScheme: theme,
    });
    const page = await context.newPage();
    try {
      const result = await measureSsrSwap(page, proxy, {
        urlPath: `/s/${storeSlug}/cart`,
        selectors: {
          main: "main",
          footer: "footer",
          heading: "main h1",
          itemsArea: "main > div:first-child",
          summaryArea: "main > section, main > div:nth-child(2)",
        },
        readySelector: 'main button[type="submit"]',
        setup: async (setupPage) => {
          await setupPage.goto(getPlatformUrl(`/s/${storeSlug}/pro-deck`), {
            waitUntil: "load",
          });
          await setupPage.getByRole("button", { name: /Add to cart/i }).click();
          await expect(
            setupPage
              .getByRole("dialog", { name: "Your cart" })
              .getByRole("link", { name: "Pro Deck" }),
          ).toBeVisible();
          await setupPage.goto(getPlatformUrl(`/s/${storeSlug}/skate-tool`), {
            waitUntil: "load",
          });
          await setupPage.getByRole("button", { name: /Add to cart/i }).click();
          await expect(
            setupPage
              .getByRole("dialog", { name: "Your cart" })
              .getByRole("link", { name: "Skate Tool" }),
          ).toBeVisible();
        },
      });
      for (const [key, before] of Object.entries(result.before)) {
        assertBoxWithinTolerance(
          `cart ${width}px ${theme} ${key}`,
          before,
          result.after[key] ?? null,
        );
      }
      expect(result.cls.score).toBeLessThanOrEqual(maxCls);
    } finally {
      await context.close();
    }
  }
});

test("blog index skeleton matches loaded post grid", async ({ browser }) => {
  for (const { width, theme } of matrix) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      colorScheme: theme,
    });
    const page = await context.newPage();
    try {
      const result = await measureSsrSwap(page, proxy, {
        urlPath: `/s/${storeSlug}/blog`,
        selectors: {
          main: "main",
          footer: "footer",
        },
        readySelector: "main article",
      });
      for (const [key, before] of Object.entries(result.before)) {
        assertBoxWithinTolerance(
          `blog ${width}px ${theme} ${key}`,
          before,
          result.after[key] ?? null,
        );
      }
      expect(result.cls.score).toBeLessThanOrEqual(maxCls);
    } finally {
      await context.close();
    }
  }
});

test("checkout, order status and unsubscribe skeletons match loaded pages", async ({
  browser,
}) => {
  for (const { width, theme } of matrix) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      colorScheme: theme,
    });
    const page = await context.newPage();
    try {
      const checkout = await measureSsrSwap(page, proxy, {
        urlPath: `/s/${storeSlug}/checkout?session_id=${encodeURIComponent(fixture.sessionId)}`,
        selectors: {
          main: "main",
          footer: "footer",
        },
        readySelector: "main h1",
      });
      for (const [key, before] of Object.entries(checkout.before)) {
        assertBoxWithinTolerance(
          `checkout ${width}px ${theme} ${key}`,
          before,
          checkout.after[key] ?? null,
        );
      }
      expect(checkout.cls.score).toBeLessThanOrEqual(maxCls);

      const orderStatus = await measureSsrSwap(page, proxy, {
        urlPath: `/s/${storeSlug}/orders/${encodeURIComponent(fixture.statusToken)}`,
        selectors: {
          main: "main",
          footer: "footer",
        },
        readySelector: "main h1",
      });
      for (const [key, before] of Object.entries(orderStatus.before)) {
        assertBoxWithinTolerance(
          `order-status ${width}px ${theme} ${key}`,
          before,
          orderStatus.after[key] ?? null,
        );
      }
      expect(orderStatus.cls.score).toBeLessThanOrEqual(maxCls);

      const unsubscribe = await measureSsrSwap(page, proxy, {
        urlPath: `/s/${storeSlug}/cart/unsubscribe/test-token`,
        selectors: {
          main: "main",
          footer: "footer",
        },
        readySelector: "main h1",
      });
      for (const [key, before] of Object.entries(unsubscribe.before)) {
        assertBoxWithinTolerance(
          `unsubscribe ${width}px ${theme} ${key}`,
          before,
          unsubscribe.after[key] ?? null,
        );
      }
      expect(unsubscribe.cls.score).toBeLessThanOrEqual(maxCls);
    } finally {
      await context.close();
    }
  }
});
