import { expect, type Frame, type Page, test } from "@playwright/test";

import {
  connectDemoStore,
  createE2eStripe,
  deliverSignedConnectWebhook,
  getHreflangMap,
  getLatestOrderForStore,
  getOrderDetails,
  getPlatformUrl,
  getStoreSubdomainUrl,
  getVariantInventory,
} from "./helpers";

interface SeedState {
  storeId: string;
  defaultLocale: string;
  stripeAccountId: string;
  variants: { id: string; name: string; price: number; inventory: number }[];
}

let state: SeedState;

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

async function completeStripeCheckout(page: Page, email: string) {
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

  await frame
    .getByRole("textbox", { name: "Card number" })
    .fill("4242424242424242");
  await frame.getByRole("textbox", { name: /Expiration/i }).fill("1234");
  await frame.getByRole("textbox", { name: /Security code/i }).fill("424");

  await frame.getByRole("button", { name: "Pay", exact: true }).click();
}

test.describe("storefront and checkout end-to-end", () => {
  test.beforeAll(async () => {
    state = await connectDemoStore();
  });

  test("serves stores via subdomain and /s/<slug> with locales and hreflang links", async ({
    page,
  }) => {
    await page.goto(getStoreSubdomainUrl("kickflip"));
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(
      page.getByRole("banner").getByRole("link", { name: "Kickflip Supply" }),
    ).toBeVisible();

    await expect
      .poll(() => getHreflangMap(page))
      .toEqual({
        en: getStoreSubdomainUrl("kickflip"),
        es: getStoreSubdomainUrl("kickflip", "/es"),
        "x-default": getStoreSubdomainUrl("kickflip"),
      });

    await page
      .getByRole("banner")
      .getByRole("button", { name: "Language: English" })
      .click();
    await page.getByRole("menuitemradio", { name: "español" }).click();
    await expect(page).toHaveURL(getStoreSubdomainUrl("kickflip", "/es"));
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(
      page.getByRole("link", { name: /Tabla clásica/ }),
    ).toBeVisible();

    await page.getByRole("link", { name: /Tabla clásica/ }).click();
    await expect(page).toHaveURL(
      getStoreSubdomainUrl("kickflip", "/es/tabla-clasica"),
    );
    await expect(
      page.getByRole("heading", { level: 1, name: "Tabla clásica" }),
    ).toBeVisible();

    await expect
      .poll(() => getHreflangMap(page))
      .toEqual({
        en: getStoreSubdomainUrl("kickflip", "/classic-deck"),
        es: getStoreSubdomainUrl("kickflip", "/es/tabla-clasica"),
        "x-default": getStoreSubdomainUrl("kickflip", "/classic-deck"),
      });

    await page.goto(getStoreSubdomainUrl("rayo"));
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(
      page.getByRole("banner").getByRole("link", { name: "Rayo Skate" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /لوح البرق/ })).toBeVisible();
    await expect
      .poll(() => getHreflangMap(page))
      .toEqual({
        ar: getStoreSubdomainUrl("rayo"),
        en: getStoreSubdomainUrl("rayo", "/en"),
        "x-default": getStoreSubdomainUrl("rayo"),
      });

    await page.goto(getStoreSubdomainUrl("rayo", "/en"));
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(
      page.getByRole("link", { name: /Lightning Deck/ }),
    ).toBeVisible();

    await page.goto(getPlatformUrl("/s/kickflip"));
    await expect(
      page.getByRole("banner").getByRole("link", { name: "Kickflip Supply" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Classic Deck/ }),
    ).toBeVisible();

    await expect
      .poll(() => getHreflangMap(page))
      .toEqual({
        en: getStoreSubdomainUrl("kickflip"),
        es: getStoreSubdomainUrl("kickflip", "/es"),
        "x-default": getStoreSubdomainUrl("kickflip"),
      });

    await page.goto(getPlatformUrl("/s/kickflip/es"));
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(
      page.getByRole("link", { name: /Tabla clásica/ }),
    ).toBeVisible();
  });

  test("buys a variant from the store subdomain, pays in Stripe test mode, and decrements stock", async ({
    page,
  }) => {
    const variant = state.variants.find((item) => item.name === '8.25"');
    if (!variant) throw new Error('Seeded 8.25" variant not found.');

    const store = { id: state.storeId, defaultLocale: state.defaultLocale };
    const initialInventory = await getVariantInventory(store, variant.id);

    await page.goto(getStoreSubdomainUrl("kickflip"));
    await page.getByRole("link", { name: /Classic Deck/ }).click();
    await expect(page).toHaveURL(
      getStoreSubdomainUrl("kickflip", "/classic-deck"),
    );

    await page.getByRole("radio", { name: '8.25"' }).check();
    await page.getByRole("button", { name: "Add to cart" }).click();
    await page.getByRole("link", { name: "View cart" }).click();
    await page.getByRole("button", { name: "Check out" }).click();

    const buyerEmail = `buyer-${Date.now()}@example.com`;
    await completeStripeCheckout(page, buyerEmail);

    await page.waitForURL(
      new RegExp(`^http://kickflip\\.localhost:\\d+/checkout\\?session_id=cs_`),
      { timeout: 45_000 },
    );

    const sessionId = new URL(page.url()).searchParams.get("session_id");
    expect(sessionId).toBeTruthy();

    await expect(
      page.getByRole("heading", { level: 1, name: "Thanks for your order" }),
    ).toBeVisible();
    await expect(page.getByText(buyerEmail)).toBeVisible();
    await expect(page.getByText("Classic Deck")).toBeVisible();
    await expect(page.getByText('8.25"')).toBeVisible();

    const order = await getOrderDetails(state.storeId, sessionId!);
    expect(order?.status).toBe("paid");
    expect(order?.email).toBe(buyerEmail);
    expect(order?.stripePaymentIntentId).toBeTruthy();
    expect(order?.paidAt).toBeTruthy();

    const remainingInventory = await getVariantInventory(store, variant.id);
    expect(remainingInventory).toBe(initialInventory - 1);

    const stripe = createE2eStripe();
    await deliverSignedConnectWebhook(stripe, {
      accountId: state.stripeAccountId,
      sessionId: sessionId!,
      type: "checkout.session.completed",
    });

    expect(await getVariantInventory(store, variant.id)).toBe(
      initialInventory - 1,
    );
  });

  test("restores stock when a buyer goes back from a checkout started from /s/<slug>", async ({
    page,
  }) => {
    const variant = state.variants.find((item) => item.name === '8.0"');
    if (!variant) throw new Error('Seeded 8.0" variant not found.');

    const store = { id: state.storeId, defaultLocale: state.defaultLocale };
    const initialInventory = await getVariantInventory(store, variant.id);

    await page.goto(getPlatformUrl("/s/kickflip"));
    await page.getByRole("link", { name: /Classic Deck/ }).click();
    await expect(page).toHaveURL(getPlatformUrl("/s/kickflip/classic-deck"));

    await page.getByRole("radio", { name: '8.0"' }).check();
    await page.getByRole("button", { name: "Add to cart" }).click();
    await page.getByRole("link", { name: "View cart" }).click();
    await page.getByRole("button", { name: "Check out" }).click();

    await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//, {
      timeout: 30_000,
    });

    const pendingOrder = await getLatestOrderForStore(state.storeId);
    expect(pendingOrder?.status).toBe("pending");
    expect(await getVariantInventory(store, variant.id)).toBe(
      initialInventory - 1,
    );

    const cancelUrl = getPlatformUrl("/s/kickflip/cart?checkout=canceled");
    await page.locator(`a[href="${cancelUrl}"]`).click();
    await expect(page).toHaveURL(cancelUrl);

    const stripe = createE2eStripe();
    const sessionId = pendingOrder!.stripeCheckoutSessionId;
    await expect
      .poll(
        async () => (await getOrderDetails(state.storeId, sessionId))?.status,
        { timeout: 20_000 },
      )
      .toBe("canceled");

    if (process.env.E2E_STRIPE_WEBHOOK_MODE !== "cli") {
      await deliverSignedConnectWebhook(stripe, {
        accountId: state.stripeAccountId,
        sessionId,
        type: "checkout.session.expired",
      });
    }

    const canceledOrder = await getOrderDetails(state.storeId, sessionId);
    expect(canceledOrder?.status).toBe("canceled");
    expect(await getVariantInventory(store, variant.id)).toBe(initialInventory);

    await page.goto(
      getPlatformUrl(`/s/kickflip/checkout?session_id=${sessionId}`),
    );
    await expect(
      page.getByRole("heading", { level: 1, name: "This checkout expired" }),
    ).toBeVisible();
  });
});
