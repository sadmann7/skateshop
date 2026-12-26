import {
  expect,
  type Frame,
  type Page,
  type Route,
  test,
} from "@playwright/test";

import {
  connectDemoStore,
  getDemoStoreProduct,
  getProductVariants,
  setShippingRates,
  setVariantInventory,
} from "./helpers";

const store = "/s/kickflip";

test.beforeAll(async () => {
  await connectDemoStore();
});

async function addToCart(page: Page, product: string, variant: string) {
  await page.goto(`${store}/${product}`);
  await page.getByRole("radio", { name: variant }).check();
  await page.getByRole("button", { name: "Add to cart", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Your cart" });
  await expect(
    sheet.getByRole("status").filter({ hasText: "Added to your cart." }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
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
  await expect(cartLink(page)).toHaveAccessibleName("Cart, 3 items");

  await page.reload();
  await expect(cartLink(page)).toHaveAccessibleName("Cart, 3 items");

  await page.goto(`${store}/cart`);
  await expect(page.getByRole("heading", { name: "Your cart" })).toBeVisible();
  const deckQuantity = page.getByRole("textbox", {
    name: 'Quantity, Classic Deck 8.0"',
  });
  await expect(deckQuantity).toHaveValue("2");
  await expect(page.getByRole("region", { name: "Summary" })).toContainText(
    "$129.97",
  );

  await Promise.all([
    waitForSave(page),
    page.getByRole("button", { name: "Increase quantity" }).first().click(),
  ]);
  await expect(deckQuantity).toHaveValue("3");
  await expect(cartLink(page)).toHaveAccessibleName("Cart, 4 items");
  await Promise.all([
    waitForSave(page),
    page.getByRole("button", { name: "Remove Grip Tape, Standard" }).click(),
  ]);
  await expect(page.getByRole("link", { name: "Grip Tape" })).toHaveCount(0);

  await page.reload();
  await expect(deckQuantity).toHaveValue("3");
  await expect(cartLink(page)).toHaveAccessibleName("Cart, 3 items");

  await page.goto("/s/rayo");
  await expect(
    page.getByRole("banner").getByRole("link", { name: /^السلة/ }),
  ).toHaveAccessibleName("السلة");
});

test("a buyer can't put more of a size in the cart than the store's limit per order", async ({
  page,
}) => {
  await page.goto(`${store}/classic-deck`);
  await page.getByRole("radio", { name: '8.0"' }).check();
  await expect(page.getByText("12 in stock")).toBeVisible();
  await expect(page.getByText("Limit 10 per order")).toBeVisible();
  await addToCart(page, "classic-deck", '8.0"');

  await page.goto(`${store}/cart`);
  const quantity = page.getByRole("textbox", {
    name: 'Quantity, Classic Deck 8.0"',
  });
  await quantity.fill("99");
  await Promise.all([waitForSave(page), quantity.press("Enter")]);
  await expect(quantity).toHaveValue("10");
  await expect(page.getByText("· Limit 10 per order")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Increase quantity" }),
  ).toBeDisabled();

  await page.reload();
  await expect(quantity).toHaveValue("10");

  await page.goto(`${store}/classic-deck`);
  await page.getByRole("radio", { name: '8.0"' }).check();
  await page.getByRole("button", { name: "Add to cart", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "up to 10 of an item" }),
  ).toBeVisible();
});

async function closeCartSheet(page: Page) {
  const sheet = page.getByRole("dialog", { name: "Your cart" });
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
}

test("a keyboard buyer keeps their place after removing items", async ({
  page,
}) => {
  await addToCart(page, "classic-deck", '8.0"');
  await addToCart(page, "grip-tape", "Standard");
  await addToCart(page, "classic-deck", '8.25"');
  await page.goto(`${store}/cart`);

  const removeButtons = page
    .getByRole("main")
    .getByRole("button", { name: /^Remove / });
  await expect(removeButtons).toHaveCount(3);
  const [, secondName, thirdName] = await removeButtons.evaluateAll((buttons) =>
    buttons.map((button) => button.textContent ?? ""),
  );

  await removeButtons.first().focus();
  await Promise.all([waitForSave(page), page.keyboard.press("Enter")]);
  await expect(
    page.getByRole("button", { name: secondName, exact: true }),
  ).toBeFocused();

  await page.getByRole("button", { name: thirdName, exact: true }).focus();
  await Promise.all([waitForSave(page), page.keyboard.press("Enter")]);
  await expect(
    page.getByRole("heading", { level: 1, name: "Your cart" }),
  ).toBeFocused();

  await page.goto(store);
  await expect(cartLink(page)).toHaveAttribute("aria-haspopup", "dialog");
  await cartLink(page).click();
  const sheet = page.getByRole("dialog", { name: "Your cart" });
  const sheetRemove = sheet.getByRole("button", {
    name: secondName,
    exact: true,
  });
  await sheetRemove.focus();
  await Promise.all([waitForSave(page), page.keyboard.press("Enter")]);
  await expect(sheet.getByText("Your cart is empty")).toBeVisible();
  await expect(sheet.getByRole("heading", { name: "Your cart" })).toBeFocused();
});

test("a keyboard buyer keeps their place when removing the only item fails", async ({
  page,
}) => {
  await addToCart(page, "grip-tape", "Standard");
  await page.goto(`${store}/cart`);
  const remove = page.getByRole("button", {
    name: "Remove Grip Tape, Standard",
    exact: true,
  });
  await expect(remove).toBeVisible();

  await page.route(`**${store}/cart`, (route) =>
    route.request().method() === "POST" ? route.abort() : route.fallback(),
  );
  await remove.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("alert").filter({ hasText: "Couldn't reach the store." }),
  ).toBeVisible();
  await expect(remove).toBeFocused();
});

test("a keyboard buyer keeps their place and hears that checkout is opening", async ({
  page,
}) => {
  await addToCart(page, "grip-tape", "Standard");
  await page.goto(`${store}/cart`);
  const summary = page.getByRole("region", { name: "Summary" });
  const checkout = summary.locator("button[type=submit]").last();
  await expect(checkout).toHaveText("Check out");

  const checkoutRequest = new Promise<Route>((resolve) => {
    void page.route(`**${store}/cart`, (route) =>
      route.request().method() === "POST" ? resolve(route) : route.fallback(),
    );
  });
  await checkout.focus();
  await page.keyboard.press("Enter");
  await expect(checkout).toBeDisabled();
  await expect(checkout).toBeFocused();
  await expect(
    summary.getByRole("status").filter({ hasText: "Opening checkout…" }),
  ).toBeAttached();

  await (await checkoutRequest).abort();
  await expect(summary.getByRole("alert")).toContainText(
    "Couldn't reach the store.",
  );
  await expect(checkout).toHaveText("Check out");
  await expect(checkout).toBeFocused();
});

test("a screen reader buyer hears a quantity's limit and the new subtotal", async ({
  page,
}) => {
  await addToCart(page, "classic-deck", '8.0"');
  await page.goto(`${store}/cart`);
  const quantity = page.getByRole("textbox", {
    name: 'Quantity, Classic Deck 8.0"',
  });
  await expect(quantity).toHaveAccessibleDescription("Limit 10 per order");
  const subtotal = page
    .getByRole("region", { name: "Summary" })
    .getByRole("status")
    .filter({ hasText: "Subtotal" });
  await expect(subtotal).toContainText("$59.99");
  await quantity.focus();
  await page.keyboard.press("ArrowUp");
  await expect(subtotal).toContainText("$119.98");
});

test("a buyer with an empty cart finds a way back to the products", async ({
  page,
}) => {
  await page.goto(`${store}/cart`);
  await expect(page.getByText("Your cart is empty")).toBeVisible();
  await expect(page.getByRole("link", { name: "Keep shopping" })).toBeVisible();

  await page.goto(store);
  await expect(cartLink(page)).toHaveAttribute("aria-haspopup", "dialog");
  await cartLink(page).click();
  const sheet = page.getByRole("dialog", { name: "Your cart" });
  await expect(sheet.getByText("Your cart is empty")).toBeVisible();
  await sheet.getByRole("link", { name: "Keep shopping" }).click();
  await expect(sheet).toBeHidden();
});

function productCard(page: Page, name: string) {
  return page.getByRole("listitem").filter({
    has: page.getByRole("link", {
      name: new RegExp(`^(Sold out |\\d+ left )?${name} `),
    }),
  });
}

test("a buyer adds a single-variant product and an optioned product from the product list", async ({
  page,
}) => {
  await page.goto(store);
  const gripTape = productCard(page, "Grip Tape").getByRole("button");
  const deckCard = productCard(page, "Classic Deck");
  const deckOptions = deckCard.getByRole("button");
  await expect(gripTape).toHaveAccessibleName("Add to cart Grip Tape");
  await expect(deckOptions).toHaveAccessibleName("Choose options Classic Deck");
  await expect(gripTape).toHaveCSS("opacity", "1");
  const tile = productCard(page, "Grip Tape").getByRole("link");
  await tile.scrollIntoViewIfNeeded();
  const tileBox = await tile.boundingBox();
  const buttonBox = await gripTape.boundingBox();
  await tile.hover();
  expect(await tile.boundingBox()).toEqual(tileBox);
  expect(await gripTape.boundingBox()).toEqual(buttonBox);

  await gripTape.focus();
  await page.keyboard.press("Enter");
  await closeCartSheet(page);
  await expect(gripTape).toBeFocused();
  await expect(cartLink(page)).toHaveAccessibleName("Cart, 1 item");

  await deckOptions.focus();
  await page.keyboard.press("Enter");
  const quickView = page.getByRole("dialog", { name: "Classic Deck" });
  await expect(quickView).toHaveAttribute("data-presentation", "dialog");
  await expect(quickView.getByText("12 in stock")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(quickView).toBeHidden();
  await expect(deckOptions).toBeFocused();

  await deckOptions.click();
  await quickView.getByRole("radio", { name: '8.25"' }).check();
  await expect(quickView.getByText("20 in stock")).toBeVisible();
  await quickView.getByRole("button", { name: "Add to cart" }).click();
  await expect(quickView).toBeHidden();
  await closeCartSheet(page);
  await expect(deckOptions).toBeFocused();
  await expect(cartLink(page)).toHaveAccessibleName("Cart, 2 items");

  await cartLink(page).click();
  await expect(
    page.getByRole("textbox", { name: "Quantity, Grip Tape Standard" }),
  ).toHaveValue("1");
  await expect(
    page.getByRole("textbox", { name: 'Quantity, Classic Deck 8.25"' }),
  ).toHaveValue("1");
  await expect(
    page.getByRole("textbox", { name: 'Quantity, Classic Deck 8.0"' }),
  ).toHaveCount(0);
});

test("a sold-out product shows no add button on the product list", async ({
  page,
}) => {
  const { storeId } = await getDemoStoreProduct("kickflip");
  const [variant] = await getProductVariants(storeId, "grip-tape");
  if (!variant) throw new Error("Grip Tape's variant was not found.");
  await setVariantInventory(variant.id, 0);
  try {
    await page.goto(store);
    const card = productCard(page, "Grip Tape");
    await expect(card.getByText("Sold out").first()).toBeVisible();
    await expect(card.getByRole("button")).toHaveCount(0);
    await expect(
      productCard(page, "Classic Deck").getByRole("button"),
    ).toBeVisible();
  } finally {
    await setVariantInventory(variant.id, variant.inventory);
  }
});

test("a buyer retries a quick view that failed to load", async ({ page }) => {
  let isDown = true;
  await page.route("**/quick-view", (route) =>
    isDown ? route.fulfill({ status: 500 }) : route.continue(),
  );
  await page.goto(store);
  await page
    .getByRole("button", { name: "Choose options Classic Deck" })
    .click();
  const quickView = page.getByRole("dialog", { name: "Classic Deck" });
  await expect(quickView.getByRole("alert")).toHaveText(
    "This product couldn't load.",
  );
  isDown = false;
  await quickView.getByRole("button", { name: "Try again" }).click();
  await expect(quickView.getByRole("radio", { name: '8.0"' })).toBeVisible();
  await expect(quickView).toBeFocused();
});

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("a buyer sees the card buttons without hovering and picks options in a sheet", async ({
    page,
  }) => {
    await page.goto(store);
    const gripTape = productCard(page, "Grip Tape").getByRole("button");
    await gripTape.scrollIntoViewIfNeeded();
    await expect(gripTape).toHaveCSS("opacity", "1");
    await gripTape.tap();
    await closeCartSheet(page);
    await expect(cartLink(page)).toHaveAccessibleName("Cart, 1 item");

    const wheelsOptions = page.getByRole("button", {
      name: "Choose options Street Wheels 52mm",
    });
    await wheelsOptions.scrollIntoViewIfNeeded();
    await expect(wheelsOptions).toHaveCSS("opacity", "1");
    await wheelsOptions.tap();
    const quickView = page.getByRole("dialog", { name: "Street Wheels 52mm" });
    await expect(quickView).toHaveAttribute("data-presentation", "sheet");
    const addButton = quickView.getByRole("button", { name: "Add to cart" });
    await expect(addButton).toBeInViewport({ ratio: 1 });
    await quickView.getByRole("radio", { name: "101A" }).tap();
    await addButton.tap();
    await expect(quickView).toBeHidden();
    await closeCartSheet(page);
    await expect(cartLink(page)).toHaveAccessibleName("Cart, 2 items");

    await page.goto(`${store}/cart`);
    await expect(
      page.getByRole("textbox", { name: "Quantity, Grip Tape Standard" }),
    ).toHaveValue("1");
    await expect(
      page.getByRole("textbox", { name: "Quantity, Street Wheels 52mm 101A" }),
    ).toHaveValue("1");
  });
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
    await expect(page.getByRole("region", { name: "Summary" })).toContainText(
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
  await page.goto(`${store}/cart`);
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
