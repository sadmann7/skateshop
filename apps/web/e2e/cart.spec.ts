import { expect, type Frame, type Page, test } from "@playwright/test";

import { seedConnectedDemoStores, setShippingRates } from "./helpers";

const store = "/s/kickflip";

test.beforeAll(async () => {
  await seedConnectedDemoStores();
});

async function addToCart(page: Page, product: string, variant: string) {
  await page.goto(`${store}/${product}`);
  await page.getByRole("radio", { name: variant }).check();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("status")).toContainText("Added to your cart.");
}

function waitForSave(page: Page) {
  return page.waitForResponse(
    (response) => response.request().method() === "POST",
  );
}

function cartLink(page: Page) {
  return page.getByRole("banner").getByRole("link", { name: /^Cart/ });
}

test("a buyer fills a cart that survives a reload and stays in its store", async ({
  page,
}) => {
  await addToCart(page, "classic-deck", '8.0"');
  await addToCart(page, "classic-deck", '8.0"');
  await addToCart(page, "grip-tape", "Standard");
  await expect(cartLink(page)).toHaveAccessibleName("Cart 3");

  await page.reload();
  await expect(cartLink(page)).toHaveAccessibleName("Cart 3");

  await cartLink(page).click();
  await expect(page.getByRole("heading", { name: "Your cart" })).toBeVisible();
  const deckQuantity = page.getByRole("textbox", {
    name: 'Quantity, Classic Deck 8.0"',
  });
  await expect(deckQuantity).toHaveValue("2");
  await expect(page.getByRole("region", { name: "Subtotal" })).toContainText(
    "$129.97",
  );

  await Promise.all([
    waitForSave(page),
    page.getByRole("button", { name: "Increase quantity" }).first().click(),
  ]);
  await expect(deckQuantity).toHaveValue("3");
  await expect(cartLink(page)).toHaveAccessibleName("Cart 4");
  await Promise.all([
    waitForSave(page),
    page.getByRole("button", { name: "Remove Grip Tape, Standard" }).click(),
  ]);
  await expect(page.getByRole("link", { name: "Grip Tape" })).toHaveCount(0);

  await page.reload();
  await expect(deckQuantity).toHaveValue("3");
  await expect(cartLink(page)).toHaveAccessibleName("Cart 3");

  await page.goto("/s/rayo");
  await expect(
    page.getByRole("banner").getByRole("link", { name: /^السلة/ }),
  ).toHaveAccessibleName("السلة");
});

test("a buyer checks out a cart of several items in one Stripe Checkout Session", async ({
  page,
}) => {
  await addToCart(page, "classic-deck", '8.25"');
  await addToCart(page, "street-wheels-52mm", "99A");
  await addToCart(page, "street-wheels-52mm", "99A");
  await cartLink(page).click();
  await page.getByRole("button", { name: "Check out" }).click();

  await page.waitForURL(/checkout\.stripe\.com/);
  await expect(page.getByText("Classic Deck")).toBeVisible();
  await expect(page.getByText("Street Wheels 52mm")).toBeVisible();
  await payOnStripe(page);

  await page.waitForURL(/\/checkout\?session_id=/);
  await expect(
    page.getByRole("heading", { name: "Thanks for your order" }),
  ).toBeVisible();
  const summary = page.getByRole("region", { name: "Order summary" });
  await expect(summary).toContainText("Classic Deck");
  await expect(summary).toContainText("Street Wheels 52mm");
  await expect(summary).toContainText("× 2");
  await expect(cartLink(page)).toHaveAccessibleName("Cart");
});

test("a buyer pays the store's shipping rate and sees it on the order", async ({
  page,
}) => {
  await setShippingRates("kickflip", [{ name: "Standard", amount: 500 }]);
  try {
    await addToCart(page, "grip-tape", "Standard");
    await cartLink(page).click();
    await expect(page.getByRole("region", { name: "Subtotal" })).toContainText(
      "Shipping from $5.00 is added at checkout.",
    );
    await page.getByRole("button", { name: "Check out" }).click();

    await page.waitForURL(/checkout\.stripe\.com/);
    await payOnStripe(page);

    await page.waitForURL(/\/checkout\?session_id=/);
    const summary = page.getByRole("region", { name: "Order summary" });
    await expect(summary).toContainText("Shipping");
    await expect(summary).toContainText("Standard");
    await expect(summary).toContainText("$5.00");
    await expect(summary).toContainText("$14.99");
  } finally {
    await setShippingRates("kickflip", []);
  }
});

test("a buyer who goes back from Stripe, by either back control, can check out again without being blocked by their own hold", async ({
  page,
}) => {
  await addToCart(page, "standard-trucks", "149");
  await cartLink(page).click();
  const quantity = page.getByRole("textbox", {
    name: "Quantity, Standard Trucks 149",
  });
  await quantity.fill("99");
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST"),
    quantity.press("Enter"),
  ]);
  await page.reload();
  const allOfThem = await quantity.inputValue();
  expect(Number(allOfThem)).toBeGreaterThan(1);

  await page.getByRole("button", { name: "Check out" }).click();
  await page.waitForURL(/checkout\.stripe\.com/);
  await page.goBack();
  await page.waitForURL(/\/cart$/);
  await page.reload();
  await expect(quantity).toHaveValue(allOfThem);
  await expect(page.getByText("Sold out")).toHaveCount(0);

  await page.getByRole("button", { name: "Check out" }).click();
  await page.waitForURL(/checkout\.stripe\.com/);
  await page.getByRole("link", { name: /^Back/ }).click();

  await page.waitForURL(/\/cart\?checkout=canceled$/);
  // Headless Chromium can leave the page unpainted after Stripe's cross-site Back link.
  await page.reload();
  await expect(quantity).toHaveValue(allOfThem);
  await page.getByRole("button", { name: "Check out" }).click();
  await page.waitForURL(/checkout\.stripe\.com/);
});

async function findFrame(page: Page, textbox: string) {
  let found: Frame | undefined;
  await expect
    .poll(
      async () => {
        for (const frame of page.frames()) {
          if (await frame.getByRole("textbox", { name: textbox }).count()) {
            found = frame;
            return true;
          }
        }
        return false;
      },
      { timeout: 30_000 },
    )
    .toBe(true);
  return found as Frame;
}

async function payOnStripe(page: Page) {
  for (const frame of page.frames()) {
    const usd = frame.getByRole("radio", { name: /^US / });
    if (await usd.count()) await usd.dispatchEvent("click");
  }

  const form = await findFrame(page, "Email");
  await form.getByRole("textbox", { name: "Email" }).fill("buyer@example.com");
  await form.getByRole("textbox", { name: "Full name" }).fill("Sam Buyer");
  const address = form.getByRole("combobox", { name: "Address" });
  await address.fill("1 Main St");
  await address.press("Escape");
  await form.getByPlaceholder("City").fill("Columbus");
  await form.getByPlaceholder("ZIP code").fill("43004");
  await form.getByRole("combobox", { name: "State" }).selectOption("OH");
  await form
    .getByRole("textbox", { name: "Card number" })
    .fill("4242424242424242");
  await form
    .getByRole("textbox", { name: "Expiration (MM/YY)" })
    .fill("12 / 34");
  await form.getByRole("textbox", { name: "Security code" }).fill("123");
  await form.getByRole("button", { name: "Pay", exact: true }).click();
}
