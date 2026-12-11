import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, type Page, test } from "@playwright/test";
import { createDb, getDatabaseUrl } from "@skateshop/db";
import { saveProduct } from "@skateshop/db/catalog";
import { addShippingRate } from "@skateshop/db/shipping";
import { ensureUser } from "@skateshop/db/users";

import {
  getE2ePort,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  signInAsOwner,
} from "./helpers";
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
const storeSlug = "skeletons-dashboard";

const matrix = [
  { width: 390, theme: "light" as const },
  { width: 390, theme: "dark" as const },
  { width: 1280, theme: "light" as const },
  { width: 1280, theme: "dark" as const },
];

async function seedFixtureStore(ownerId: string) {
  const db = createDb(getDatabaseUrl());
  try {
    await ensureUser(db, ownerId);
    await db.$client.query(
      "delete from skateshop.orders where store_id in (select id from skateshop.stores where slug = $1)",
      [storeSlug],
    );
    await db.$client.query("delete from skateshop.stores where slug = $1", [
      storeSlug,
    ]);

    const storeRes = await db.$client.query<{ id: string }>(
      `insert into skateshop.stores
         (slug, name, description, owner_id, country, currency, default_locale, locales, can_accept_payments, stripe_account_id, accent_color, cart_behavior)
       values ($1, 'Skeletons Dashboard', 'Decks, wheels and hardware for street skating.', $2, 'us', 'usd', 'en', '{en}', true, 'acct_skeletons_dash', '#FFC800', 'sheet')
       returning id`,
      [storeSlug, ownerId],
    );
    const storeId = storeRes.rows[0]!.id;

    const fixtureProducts = [
      {
        name: "Classic Deck",
        slug: "classic-deck",
        description: "Seven-ply maple with a medium concave.",
        variants: [
          { name: '8.0"', sku: "DECK-80", price: 5999, inventory: 12 },
          { name: '8.25"', sku: "DECK-825", price: 5999, inventory: 0 },
          { name: '8.5"', sku: "DECK-85", price: 5999, inventory: 0 },
        ],
      },
      {
        name: "Pro Deck",
        slug: "pro-deck",
        description: "Steeper kick for technical street.",
        variants: [
          { name: '8.0"', sku: "PRO-80", price: 6999, inventory: 8 },
          { name: '8.25"', sku: "PRO-825", price: 6999, inventory: 0 },
        ],
      },
      {
        name: "Cruiser Complete",
        slug: "cruiser-complete",
        description: "Ready to roll right out of the box.",
        variants: [
          { name: "Red", sku: "CRU-RED", price: 11999, inventory: 1 },
          { name: "Mint", sku: "CRU-MINT", price: 11999, inventory: 1 },
        ],
      },
      {
        name: "Hollow Trucks",
        slug: "hollow-trucks",
        description: "Hollow kingpin and axle for lighter pop.",
        variants: [
          { name: "139", sku: "TRK-139", price: 6499, inventory: 0 },
          { name: "149", sku: "TRK-149", price: 6499, inventory: 10 },
        ],
      },
      {
        name: "Standard Trucks",
        slug: "standard-trucks",
        description: "Cast aluminum trucks with responsive bushings.",
        variants: [
          { name: "139", sku: "STRK-139", price: 5499, inventory: 14 },
          { name: "149", sku: "STRK-149", price: 5499, inventory: 12 },
        ],
      },
      {
        name: "Street Wheels 52mm",
        slug: "street-wheels-52mm",
        description: "Hard urethane wheels for ledges.",
        variants: [
          { name: "52mm 101A", sku: "WHL-52", price: 3899, inventory: 15 },
          { name: "54mm 99A", sku: "WHL-54", price: 3899, inventory: 15 },
        ],
      },
      {
        name: "Cruiser Wheels 60mm",
        slug: "cruiser-wheels-60mm",
        description: "Soft cruiser wheels for rough pavement.",
        variants: [
          { name: "60mm 78A", sku: "WHL-60", price: 4299, inventory: 15 },
        ],
      },
      {
        name: "Skate Tool",
        slug: "skate-tool",
        description: "All-in-one T-tool.",
        variants: [
          { name: "Standard", sku: "TOOL-1", price: 1499, inventory: 20 },
        ],
      },
      {
        name: "Hardware Set",
        slug: "hardware-set",
        description: "Eight 7/8 inch bolts and locknuts.",
        variants: [{ name: '7/8"', sku: "HW-78", price: 699, inventory: 30 }],
      },
      {
        name: "Grip Tape",
        slug: "grip-tape",
        description: "Perforated sheet for bubble-free application.",
        variants: [
          { name: "Black", sku: "GRP-BLK", price: 1199, inventory: 25 },
          { name: "Clear", sku: "GRP-CLR", price: 1199, inventory: 1 },
        ],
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

    const firstVariantRes = await db.$client.query<{ id: string }>(
      "select id from skateshop.variants where store_id = $1 and product_id = $2 limit 1",
      [storeId, productIds[0]!],
    );
    const firstVariantId = firstVariantRes.rows[0]!.id;

    const collectionDefs = [
      ["Decks", "decks"],
      ["Trucks", "trucks"],
      ["Wheels", "wheels"],
      ["Hardware", "hardware"],
    ] as const;
    for (const [position, [name, slug]] of collectionDefs.entries()) {
      const colRes = await db.$client.query<{ id: string }>(
        "insert into skateshop.collections (store_id, position) values ($1, $2) returning id",
        [storeId, position],
      );
      await db.$client.query(
        "insert into skateshop.collection_translations (collection_id, store_id, locale, name, slug, description) values ($1, $2, 'en', $3, $4, 'Fixture collection.')",
        [colRes.rows[0]!.id, storeId, name, slug],
      );
    }

    const now = Date.now();
    for (let i = 0; i < 27; i++) {
      const isCanceled = i >= 25;
      const isRecent = i < 20;
      const daysAgo = isCanceled ? i - 22 : isRecent ? i + 1 : i + 15;
      const subtotal = isRecent ? 5999 : 4499;
      const total = subtotal + 599;
      const paidAt = new Date(now - daysAgo * 24 * 60 * 60 * 1000);
      const email = `buyer-${(i % 20) + 1}@example.com`;
      const orderRes = await db.$client.query<{ id: string }>(
        `insert into skateshop.orders
           (store_id, stripe_account_id, stripe_checkout_session_id, status, currency, subtotal, shipping_total, tax_total, total, locale, email, shipping_address, paid_at, created_at)
         values ($1, 'acct_skeletons_dash', $2, $3, 'usd', $4, 599, 0, $5, 'en', $6, $7::jsonb, $8, $9)
         returning id`,
        [
          storeId,
          `cs_test_dash_skel_${i}`,
          isCanceled ? "canceled" : "paid",
          subtotal,
          total,
          email,
          JSON.stringify({
            name: `Skater ${(i % 20) + 1}`,
            line1: "412 High St",
            city: "Columbus",
            state: "OH",
            postalCode: "43215",
            country: "US",
          }),
          isCanceled ? null : paidAt,
          paidAt,
        ],
      );
      await db.$client.query(
        `insert into skateshop.order_items
           (order_id, store_id, variant_id, product_name, variant_name, quantity, unit_price)
         values ($1, $2, $3, 'Classic Deck', '8.0"', 1, 5999)`,
        [orderRes.rows[0]!.id, storeId, firstVariantId],
      );
    }

    await addShippingRate(db, storeId, { name: "Local pickup", amount: 0 });
    await addShippingRate(db, storeId, {
      name: "Standard (5–7 days)",
      amount: 599,
    });
    await addShippingRate(db, storeId, {
      name: "Express (2 days)",
      amount: 1499,
    });

    const pageDefs = [
      ["Terms", "terms", "terms"],
      ["Shipping", "shipping", "shipping"],
      ["Refunds", "refunds", "refund"],
      ["Privacy", "privacy", "privacy"],
    ] as const;
    for (const [position, [title, slug, kind]] of pageDefs.entries()) {
      const pageRes = await db.$client.query<{ id: string }>(
        "insert into skateshop.store_pages (store_id, position, kind, is_visible) values ($1, $2, $3, true) returning id",
        [storeId, position, kind],
      );
      await db.$client.query(
        "insert into skateshop.store_page_translations (page_id, store_id, locale, title, slug, body) values ($1, $2, 'en', $3, $4, 'Store page copy.')",
        [pageRes.rows[0]!.id, storeId, title, slug],
      );
    }

    const postTitles = [
      ["Fall Drop", "fall-drop"],
      ["Wheel Guide", "wheel-guide"],
      ["Truck Sizing", "truck-sizing"],
      ["Shop Hours", "shop-hours"],
    ] as const;
    for (const [index, [title, slug]] of postTitles.entries()) {
      const postRes = await db.$client.query<{ id: string }>(
        "insert into skateshop.store_posts (store_id, status, published_at) values ($1, 'published', $2) returning id",
        [storeId, new Date(now - (index + 1) * 86_400_000)],
      );
      await db.$client.query(
        "insert into skateshop.store_post_translations (post_id, store_id, locale, title, slug, excerpt, body) values ($1, $2, 'en', $3, $4, 'Post summary.', 'Full post copy.')",
        [postRes.rows[0]!.id, storeId, title, slug],
      );
    }
  } finally {
    await db.$client.end();
  }
}

function assertBoxMatch(
  label: string,
  before: BoxMetrics | null | undefined,
  after: BoxMetrics | null | undefined,
  options: {
    checkHeight?: boolean;
    checkWidth?: boolean;
    tolerance?: number;
  } = {},
) {
  const tolerance = options.tolerance ?? maxPxShift;
  expect(before, `${label}: skeleton element missing`).not.toBeNull();
  expect(after, `${label}: loaded element missing`).not.toBeNull();
  const delta = diffBox(before ?? null, after ?? null)!;
  expect(
    Math.abs(delta.dx),
    `${label}: x shifted by ${delta.dx}px`,
  ).toBeLessThanOrEqual(tolerance);
  expect(
    Math.abs(delta.dy),
    `${label}: y shifted by ${delta.dy}px`,
  ).toBeLessThanOrEqual(tolerance);
  if (options.checkWidth !== false) {
    expect(
      Math.abs(delta.dw),
      `${label}: width changed by ${delta.dw}px`,
    ).toBeLessThanOrEqual(tolerance);
  }
  if (options.checkHeight !== false) {
    expect(
      Math.abs(delta.dh),
      `${label}: height changed by ${delta.dh}px`,
    ).toBeLessThanOrEqual(tolerance);
  }
}

async function runHeldSwap(
  page: Page,
  proxy: StreamHoldProxy,
  urlPath: string,
  options: {
    waitShell: string;
    readySelector: string;
    selectors: Record<string, string>;
  },
) {
  const hold = proxy.holdNextDocument();
  const nav = page.goto(proxy.url(urlPath), {
    waitUntil: "load",
    timeout: 60_000,
  });
  await hold.shellFlushed;
  await page
    .locator(options.waitShell)
    .first()
    .waitFor({ state: "attached", timeout: 15_000 });
  await waitForLayoutStable(page);
  const before = await measureBoxes(page, options.selectors);

  await resetCls(page);
  hold.release();

  await nav;
  await page
    .locator(options.readySelector)
    .first()
    .waitFor({ state: "visible", timeout: 20_000 });
  await waitForLayoutStable(page);
  const after = await measureBoxes(page, options.selectors);
  const cls = await readCls(page);

  return { before, after, cls };
}

test.describe("dashboard loading skeletons match loaded layouts", () => {
  test.describe.configure({ mode: "serial" });

  let proxy: StreamHoldProxy;
  let ownerId: string;

  test.beforeAll(async () => {
    ownerId = await getOwnerId();
    await seedFixtureStore(ownerId);
    proxy = await createStreamHoldProxy(getE2ePort());
  });

  test.afterAll(async () => {
    await proxy?.close();
    await removeStore(storeSlug);
  });

  async function createAuthState(browser: import("@playwright/test").Browser) {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await setupClerkTestingToken({ page });
      await signInAsOwner(page, ownerId);
      return await context.storageState();
    } finally {
      await context.close();
    }
  }

  async function openAuthedPage(
    browser: import("@playwright/test").Browser,
    storageState: Awaited<ReturnType<typeof createAuthState>>,
    width: number,
    theme: "light" | "dark",
  ) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      colorScheme: theme,
      storageState,
    });
    const page = await context.newPage();
    await setupClerkTestingToken({ page });
    await installClsObserver(page);
    return { context, page };
  }

  test("store overview and dashboard shell swap without shift", async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const storageState = await createAuthState(browser);
    for (const { width, theme } of matrix) {
      const { context, page } = await openAuthedPage(
        browser,
        storageState,
        width,
        theme,
      );
      try {
        const { before, after, cls } = await runHeldSwap(
          page,
          proxy,
          `/dashboard/${storeSlug}`,
          {
            waitShell: "main",
            readySelector: "main h2#sales-chart-heading",
            selectors: {
              sidebar: "aside > div:first-child",
              mobileHeader: "header",
              header: "main > div:first-child",
              stats: "main dl",
              charts: "main dl + div",
              bottom: "main > div:last-child",
            },
          },
        );
        const tag = `overview ${width}px ${theme}`;
        expect(cls.score, `${tag}: CLS ${cls.score}`).toBeLessThanOrEqual(
          maxCls,
        );
        if (width >= 1280) {
          assertBoxMatch(`${tag} sidebar`, before.sidebar, after.sidebar);
        } else {
          assertBoxMatch(
            `${tag} mobileHeader`,
            before.mobileHeader,
            after.mobileHeader,
          );
        }
        assertBoxMatch(`${tag} header`, before.header, after.header);
        assertBoxMatch(`${tag} stats`, before.stats, after.stats);
        assertBoxMatch(`${tag} charts`, before.charts, after.charts);
        assertBoxMatch(`${tag} bottom`, before.bottom, after.bottom, {
          checkHeight: false,
        });
      } finally {
        await context.close();
      }
    }
  });

  test("products, orders and customers tables match DataTableSkeleton", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const tables = [
      { name: "products", path: `/dashboard/${storeSlug}/products` },
      { name: "orders", path: `/dashboard/${storeSlug}/orders` },
      { name: "customers", path: `/dashboard/${storeSlug}/customers` },
    ];
    const storageState = await createAuthState(browser);
    for (const { width, theme } of matrix) {
      const { context, page } = await openAuthedPage(
        browser,
        storageState,
        width,
        theme,
      );
      try {
        for (const table of tables) {
          const { before, after, cls } = await runHeldSwap(
            page,
            proxy,
            table.path,
            {
              waitShell: "main",
              readySelector: "main table",
              selectors: {
                main: "main",
                header: "main > div:first-child",
              },
            },
          );
          const tag = `${table.name} ${width}px ${theme}`;
          expect(cls.score, `${tag}: CLS ${cls.score}`).toBeLessThanOrEqual(
            maxCls,
          );
          assertBoxMatch(`${tag} header`, before.header, after.header);
          assertBoxMatch(`${tag} main`, before.main, after.main);
        }
      } finally {
        await context.close();
      }
    }
  });

  test("inventory grid, collections, shipping and product import match loaded layouts", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const routes = [
      {
        name: "inventory",
        path: `/dashboard/${storeSlug}/inventory`,
        readySelector: 'main [role="grid"]',
      },
      {
        name: "collections",
        path: `/dashboard/${storeSlug}/collections`,
        readySelector: 'main a[href*="/collections/"]',
      },
      {
        name: "shipping",
        path: `/dashboard/${storeSlug}/shipping`,
        readySelector: "main form",
      },
      {
        name: "product-import",
        path: `/dashboard/${storeSlug}/products/import`,
        readySelector: 'main input[type="file"]',
      },
    ];
    const storageState = await createAuthState(browser);
    for (const { width, theme } of matrix) {
      const { context, page } = await openAuthedPage(
        browser,
        storageState,
        width,
        theme,
      );
      try {
        for (const route of routes) {
          const { before, after, cls } = await runHeldSwap(
            page,
            proxy,
            route.path,
            {
              waitShell: "main",
              readySelector: route.readySelector,
              selectors: {
                main: "main",
                header: "main > div:first-child",
              },
            },
          );
          const tag = `${route.name} ${width}px ${theme}`;
          expect(cls.score, `${tag}: CLS ${cls.score}`).toBeLessThanOrEqual(
            maxCls,
          );
          assertBoxMatch(`${tag} header`, before.header, after.header);
          assertBoxMatch(`${tag} main`, before.main, after.main, {
            tolerance: route.name === "shipping" ? 10 : maxPxShift,
          });
        }
      } finally {
        await context.close();
      }
    }
  });

  test("storefront editors match loaded layouts", async ({ browser }) => {
    test.setTimeout(240_000);
    const editors = [
      {
        name: "style-editor",
        path: `/dashboard/${storeSlug}/storefront`,
        readySelector: "main [role='radiogroup']",
        cardSelector: null,
      },
      {
        name: "home-editor",
        path: `/dashboard/${storeSlug}/storefront/home`,
        readySelector: "main h1",
        cardSelector: null,
      },
      {
        name: "cart-editor",
        path: `/dashboard/${storeSlug}/storefront/cart`,
        readySelector: "main [role='radiogroup']",
        cardSelector: "main section, main > div > div > div",
      },
      {
        name: "pages-editor",
        path: `/dashboard/${storeSlug}/storefront/pages`,
        readySelector: 'main a[href*="/storefront/pages/"] >> visible=true',
        cardSelector: null,
      },
      {
        name: "blog-editor",
        path: `/dashboard/${storeSlug}/storefront/blog`,
        readySelector: 'main a[href*="/storefront/blog/"] >> visible=true',
        cardSelector: null,
      },
    ];
    const storageState = await createAuthState(browser);
    for (const { width, theme } of matrix) {
      const { context, page } = await openAuthedPage(
        browser,
        storageState,
        width,
        theme,
      );
      try {
        for (const editor of editors) {
          const selectors: Record<string, string> = {
            main: "main",
            header: "header",
            ...(editor.cardSelector ? { card: editor.cardSelector } : {}),
          };
          const { before, after, cls } = await runHeldSwap(
            page,
            proxy,
            editor.path,
            {
              waitShell: "main",
              readySelector: editor.readySelector,
              selectors,
            },
          );
          const tag = `${editor.name} ${width}px ${theme}`;
          expect(cls.score, `${tag}: CLS ${cls.score}`).toBeLessThanOrEqual(
            maxCls,
          );
          assertBoxMatch(`${tag} header`, before.header, after.header);
          if (editor.cardSelector) {
            assertBoxMatch(`${tag} card`, before.card, after.card);
          } else {
            assertBoxMatch(`${tag} main`, before.main, after.main, {
              checkHeight:
                editor.name !== "pages-editor" && editor.name !== "blog-editor",
            });
          }
        }
      } finally {
        await context.close();
      }
    }
  });

  test("platform stores list and account page match loaded layouts", async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await setupClerkTestingToken({ page });
      await installClsObserver(page);
      await signInAsOwner(page, ownerId);

      for (const { width, theme } of matrix) {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ colorScheme: theme });

        const storesSwap = await runHeldSwap(page, proxy, "/dashboard", {
          waitShell: "main",
          readySelector: `main a[href="/dashboard/${storeSlug}"]`,
          selectors: {
            header: "main > div:first-child",
            list: "main ul",
          },
        });
        const storesTag = `dashboard-stores ${width}px ${theme}`;
        expect(
          storesSwap.cls.score,
          `${storesTag}: CLS ${storesSwap.cls.score}`,
        ).toBeLessThanOrEqual(maxCls);
        assertBoxMatch(
          `${storesTag} header`,
          storesSwap.before.header,
          storesSwap.after.header,
        );
        assertBoxMatch(
          `${storesTag} list`,
          storesSwap.before.list,
          storesSwap.after.list,
          { checkHeight: false },
        );

        const accountSsrSwap = await runHeldSwap(page, proxy, "/account", {
          waitShell: "main",
          readySelector: 'main button:has-text("Sign out")',
          selectors: {
            header: "main > div:first-child",
            aside: "main aside",
          },
        });
        const accountTag = `account ${width}px ${theme}`;
        expect(
          accountSsrSwap.cls.score,
          `${accountTag} SSR: CLS ${accountSsrSwap.cls.score}`,
        ).toBeLessThanOrEqual(maxCls);
        assertBoxMatch(
          `${accountTag} SSR header`,
          accountSsrSwap.before.header,
          accountSsrSwap.after.header,
        );
        if (width >= 1280) {
          assertBoxMatch(
            `${accountTag} SSR aside`,
            accountSsrSwap.before.aside,
            accountSsrSwap.after.aside,
            { checkHeight: false },
          );
        }

        await resetCls(page);
        await page.goto(getPlatformUrl("/account"), {
          waitUntil: "load",
          timeout: 60_000,
        });
        await page
          .locator('main h2:has-text("Active sessions")')
          .waitFor({ state: "visible", timeout: 20_000 });
        await waitForLayoutStable(page);
        const clientCls = await readCls(page);
        expect(
          clientCls.score,
          `${accountTag} client hydration: CLS ${clientCls.score}`,
        ).toBeLessThanOrEqual(maxCls);
      }
    } finally {
      await context.close();
    }
  });
});
