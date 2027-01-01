import { expect, type Page, type Route, test } from "@playwright/test";

import { getOwnerId, getPlatformUrl, signInAsOwner } from "./helpers";

async function openLanding(page: Page) {
  await page.goto(getPlatformUrl("/"));
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByRole("main").getByRole("link", { name: "Create my store" }),
  ).toBeVisible();
}

async function tabThroughPage(page: Page) {
  await page.evaluate(() => {
    const shadows = new Map<Element, string>();
    for (const element of document.querySelectorAll(
      "a, button, [data-slot='slider-thumb']",
    )) {
      shadows.set(element, getComputedStyle(element).boxShadow);
    }
    Object.assign(window, { restingShadows: shadows });
  });
  const stops: { name: string; indicator: string }[] = [];
  for (let step = 0; step < 100; step++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(async () => {
      const element = document.activeElement;
      if (!element || element === document.body) return null;
      if (element.localName === "nextjs-portal") return { skip: true };
      const isHidden = getComputedStyle(element).opacity === "0";
      const target =
        (isHidden && element.closest("label, [data-slot='slider-thumb']")) ||
        element;
      await Promise.allSettled(
        target.getAnimations().map((animation) => animation.finished),
      );
      const style = getComputedStyle(target);
      const restingShadows = (
        window as unknown as { restingShadows: Map<Element, string> }
      ).restingShadows;
      const hasOutline =
        style.outlineStyle !== "none" &&
        Number.parseFloat(style.outlineWidth) >= 2;
      const layerPattern = /,(?![^(]*\))/;
      const resting = new Set(
        (restingShadows.get(target) ?? "").split(layerPattern),
      );
      const hasRing = style.boxShadow
        .split(layerPattern)
        .some(
          (layer) =>
            !resting.has(layer) && / 0px 0px 0px (?!0px)[\d.]+px/.test(layer),
        );
      return {
        name: (
          element.getAttribute("aria-label") ||
          (element instanceof HTMLInputElement
            ? element.labels?.[0]?.textContent || element.type
            : element.textContent) ||
          ""
        ).trim(),
        indicator: hasOutline ? "outline" : hasRing ? "ring" : "none",
      };
    });
    if (!stop) break;
    if ("skip" in stop) continue;
    stops.push(stop);
  }
  return stops;
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test("every control on the landing page shows a focus indicator", async ({
      page,
    }) => {
      await openLanding(page);

      const stops = await tabThroughPage(page);

      expect(stops.length).toBeGreaterThan(5);
      expect(stops.map((stop) => stop.name)).toContain("Demo store");
      for (const stop of stops) {
        expect
          .soft(stop.indicator, `focus indicator on "${stop.name}"`)
          .not.toBe("none");
      }
    });
  });
}

for (const width of [320, 360, 390]) {
  test(`the landing page doesn't scroll sideways at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await openLanding(page);

    const scrollWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(scrollWidth).toBe(width);

    const command = page.getByText("git clone");
    const box = await command.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  });
}

test("a visitor's store name reaches the preview, the address and sign-up", async ({
  page,
}) => {
  await openLanding(page);

  await page.getByLabel("Name your store").fill("Fern & Clay");

  const hero = page.getByRole("region", { name: "Open your own online store" });
  await expect(hero.getByText("Fern & Clay", { exact: true })).toBeVisible();
  await expect(hero.getByText(/^fern-clay\./)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Set up Fern & Clay today" }),
  ).toBeVisible();

  await page.getByLabel("Name your store").press("Enter");
  await page.waitForURL(/\/sign-up/);
  expect(new URL(page.url()).searchParams.get("redirect_url")).toBe(
    "/dashboard/new?name=Fern+%26+Clay",
  );
});

test("buying in the preview store shows the sale and an order to ship", async ({
  page,
}) => {
  await openLanding(page);

  await page.getByRole("button", { name: "Buy Blue teapot" }).click();

  await expect(page.getByText("Sold: Blue teapot for $64.00")).toBeVisible();
  await expect(page.getByText("$61.84 to you")).toBeVisible();
  await expect(page.getByText("2 left")).toBeVisible();
  const orders = page.getByRole("region", { name: "Orders reach" });
  await expect(orders.getByText("Blue teapot")).toBeVisible();

  await orders.getByRole("button", { name: "Mark as shipped" }).click();
  await expect(orders.getByText("Shipping email sent")).toBeVisible();
});

for (const width of [1280, 390, 360, 320]) {
  test(`shipping the example order keeps its card's height at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await openLanding(page);
    const card = page.getByRole("form", { name: "Ready to ship" });
    const { height } = (await card.boundingBox())!;

    await card.getByRole("button", { name: "Mark as shipped" }).click();

    const shippedCard = page.getByRole("form", { name: "Shipped" });
    await expect(shippedCard.getByRole("status")).toHaveText(/^Saved/);
    expect((await shippedCard.boundingBox())!.height).toBe(height);

    await shippedCard.getByLabel(/Tracking number/).fill("1Z999AA10123456799");
    await expect(shippedCard.getByRole("status")).toBeEmpty();
    expect((await shippedCard.boundingBox())!.height).toBe(height);
  });
}

test("the example order keeps its tracking number whole on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openLanding(page);
  await page.getByRole("button", { name: "Mark as shipped" }).click();
  const lines = await page
    .getByText("marked it shipped · tracking 1Z999AA10123456784")
    .evaluate((node) => {
      const text = node.firstChild!;
      const range = document.createRange();
      range.setStart(text, text.textContent!.indexOf("1Z999"));
      range.setEnd(text, text.textContent!.length);
      return range.getClientRects().length;
    });
  expect(lines).toBe(1);
});

test("the focus ring on a store color clears every color's name", async ({
  page,
}) => {
  await openLanding(page);
  const radios = page
    .getByRole("group", { name: "Store color" })
    .getByRole("radio");
  await radios.first().focus();
  for (let index = 0; index < (await radios.count()); index++) {
    await expect(radios.nth(index)).toBeFocused();
    const crossedNames = await radios.nth(index).evaluate((radio) => {
      const choice = radio.closest("label")!;
      const { outlineOffset, outlineWidth } = getComputedStyle(choice);
      const outer =
        Number.parseFloat(outlineOffset) + Number.parseFloat(outlineWidth);
      const box = choice.getBoundingClientRect();
      const names = choice.parentElement!.querySelectorAll("label");
      return Array.from(names)
        .filter((label) => {
          const range = document.createRange();
          range.selectNodeContents(label.lastChild!);
          const name = range.getBoundingClientRect();
          return label === choice
            ? name.left < box.left || name.right > box.right
            : name.left < box.right + outer && name.right > box.left - outer;
        })
        .map((label) => label.textContent);
    });
    expect(crossedNames).toEqual([]);
    await page.keyboard.press("ArrowRight");
  }
});

test("the pickers under the preview change the whole page by keyboard", async ({
  page,
}) => {
  await openLanding(page);
  const orders = page.getByRole("region", { name: "Orders reach" });
  const languages = page.getByRole("region", { name: "Your store in" });
  await expect(orders.getByText("Bottle vase")).toBeVisible();
  await expect(languages.getByText("Tetera azul")).toBeVisible();

  await page.getByRole("button", { name: "Buy Bottle vase" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "Pottery" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Plants" })).toBeChecked();
  await expect(
    page.getByRole("button", { name: "Buy Round cactus" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Sell it for $18.00" }),
  ).toBeVisible();
  await expect(orders.getByText("Round cactus")).toBeVisible();
  await expect(languages.getByText("Planta cebra")).toBeVisible();

  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Use my photo" }),
  ).toBeFocused();

  const stage = page.locator(".hero-stage");
  await expect(stage).toHaveCSS("background-color", "rgb(23, 23, 23)");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await expect(stage).not.toHaveCSS("background-color", "rgb(23, 23, 23)");
});

for (const width of [1280, 390]) {
  test(`picking a product keeps every chip in place at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await openLanding(page);
    const products = page.getByRole("group", { name: "What do you sell?" });

    function getChipBoxes() {
      return products.evaluate((group) => {
        const origin = group.getBoundingClientRect();
        const chips = group.querySelectorAll("label, button:not([role=radio])");
        return Array.from(chips, (chip) => {
          const box = chip.getBoundingClientRect();
          return {
            name: chip.textContent,
            x: box.x - origin.x,
            y: box.y - origin.y,
            width: box.width,
            height: box.height,
          };
        });
      });
    }

    const boxes = await getChipBoxes();
    expect(boxes).toHaveLength(4);

    const radios = products.getByRole("radio");
    for (const index of [1, 2, 0]) {
      await radios.nth(index).click();
      await expect(radios.nth(index)).toBeChecked();
      expect(await getChipBoxes()).toEqual(boxes);
    }
  });
}

for (const width of [320, 390, 440, 768, 1024, 1280]) {
  test(`picking a product or color moves nothing below the preview at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await openLanding(page);
    const hero = page.getByRole("region", {
      name: "Open your own online store",
    });

    function getPickersTop() {
      return hero
        .getByRole("group", { name: "What do you sell?" })
        .evaluate(
          (group) => group.getBoundingClientRect().top + window.scrollY,
        );
    }

    const top = await getPickersTop();
    await hero.getByRole("button", { name: "Buy Striped mug" }).click();
    await expect(hero.getByText("Sold: Striped mug")).toBeVisible();
    expect(await getPickersTop()).toBe(top);

    for (const name of ["Plants", "Skateboards", "Olive", "Mist", "Pottery"]) {
      const radio = hero.getByRole("radio", { name });
      await radio.click();
      await expect(radio).toBeChecked();
      expect(await getPickersTop()).toBe(top);
    }
  });
}

test("a visitor's own photo becomes the product", async ({ page }) => {
  await openLanding(page);

  await page
    .getByLabel("Photo of something you sell")
    .setInputFiles("public/images/landing/aloe.webp");
  await page.getByLabel("Product name").fill("Aloe in glass");
  await page.getByLabel("Price in dollars").fill("40");

  await expect(
    page.getByRole("heading", { name: "Sell it for $40.00, keep $38.54" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Buy Aloe in glass" }).click();
  await expect(page.getByText("Sold: Aloe in glass for $40.00")).toBeVisible();
});

test("skipping to content passes the landing page's menu", async ({ page }) => {
  await openLanding(page);
  await expect(
    page.getByRole("banner").getByRole("link", { name: "Sign in" }),
  ).toBeVisible();

  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Name your store")).toBeFocused();
});

test("the landing page says payments are in test mode", async ({ page }) => {
  await openLanding(page);

  await expect(
    page.getByText("In preview: test payments only, no real cards yet."),
  ).toBeVisible();
});

test("a store name typed before the page's scripts load is kept", async ({
  page,
}) => {
  const heldRoutes: Route[] = [];
  let areScriptsHeld = true;
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    if (areScriptsHeld) heldRoutes.push(route);
    else await route.continue();
  });

  await page.goto(getPlatformUrl("/"), { waitUntil: "commit" });
  await page.getByLabel("Name your store").fill("Fern & Clay");
  expect(heldRoutes.length).toBeGreaterThan(0);
  areScriptsHeld = false;
  await Promise.all(heldRoutes.map((route) => route.continue()));

  await expect(
    page.getByRole("main").getByRole("link", { name: "Create my store" }),
  ).toHaveAttribute("href", /Fern/);
});

for (const [width, height] of [
  [1512, 802],
  [1440, 780],
  [1280, 720],
] as const) {
  test(`the store pickers fit in a ${width}x${height} window`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openLanding(page);
    const colors = page.getByRole("radiogroup", { name: "Store color" });

    async function expectColorsInView() {
      await expect(colors).toBeInViewport({ ratio: 1 });
      const box = await colors.boundingBox();
      expect(box!.y + box!.height).toBeLessThanOrEqual(height - 16);
    }

    await expectColorsInView();

    await page.getByRole("button", { name: "Buy Blue teapot" }).click();
    await expect(page.getByText("Sold: Blue teapot")).toBeVisible();
    await expectColorsInView();

    await page
      .getByLabel("Photo of something you sell")
      .setInputFiles("public/images/landing/aloe.webp");
    await expect(page.getByLabel("Product name")).toBeVisible();
    await expectColorsInView();
  });
}

test("a visitor's color, products and store name are kept when they come back", async ({
  page,
}) => {
  const hydrationErrors: string[] = [];
  page.on("console", (message) => {
    if (/hydrat/i.test(message.text())) hydrationErrors.push(message.text());
  });
  await openLanding(page);
  const header = page.getByRole("banner");

  async function expectChoicesKept() {
    await expect(page.getByRole("radio", { name: "Olive" })).toBeChecked();
    await expect(page.getByRole("radio", { name: "Plants" })).toBeChecked();
    await expect(page.getByLabel("Name your store")).toHaveValue("Fern & Clay");
    await expect(page.locator(".hero-stage")).toHaveCSS(
      "background-color",
      "rgb(29, 29, 22)",
    );
  }

  await page.getByRole("radio", { name: "Olive" }).click();
  await page.getByRole("radio", { name: "Plants" }).click();
  await page.getByLabel("Name your store").fill("Fern & Clay");
  await expectChoicesKept();

  await header.getByRole("link", { name: "Sign in" }).click();
  await page.waitForURL(/\/sign-in/);
  await page.goBack();
  await expectChoicesKept();

  await page.reload();
  await expectChoicesKept();

  await page.goto(getPlatformUrl("/sign-in"));
  await page.locator('a[href="/"]').first().click();
  await expectChoicesKept();
  expect(hydrationErrors).toEqual([]);
});

test("a saved color shows before the page's scripts load", async ({ page }) => {
  await openLanding(page);
  await page.getByRole("radio", { name: "Olive" }).click();

  await page.route(/\/_next\/static\/.*\.js/, () => {});
  await page.reload({ waitUntil: "commit" });

  await expect(page.locator(".hero-stage")).toHaveCSS(
    "background-color",
    "rgb(29, 29, 22)",
  );
});

test("the dark theme shows the light shade of the picked color", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openLanding(page);

  await page.getByRole("radio", { name: "Olive" }).click();

  await expect(
    page.getByRole("main").getByRole("link", { name: "Create my store" }),
  ).toHaveCSS("background-color", "rgb(232, 232, 227)");
});

test("the landing page's pickers work with storage blocked", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "sessionStorage", {
      get() {
        throw new DOMException("Blocked", "SecurityError");
      },
    });
  });
  await openLanding(page);

  await page.getByRole("radio", { name: "Olive" }).click();

  await expect(page.locator(".hero-stage")).toHaveCSS(
    "background-color",
    "rgb(29, 29, 22)",
  );
});

async function holdClerk(page: Page) {
  const heldRoutes: Route[] = [];
  let isHeld = true;
  await page.route(/\/npm\/@clerk\//, async (route) => {
    if (isHeld) heldRoutes.push(route);
    else await route.continue();
  });
  return async function release() {
    await expect.poll(() => heldRoutes.length).toBeGreaterThan(0);
    isHeld = false;
    await Promise.all(heldRoutes.map((route) => route.continue()));
    await page.waitForFunction(() => window.Clerk?.loaded);
  };
}

function getHeaderLinks(page: Page) {
  return page.getByRole("banner").evaluate((header) =>
    Array.from(header.querySelectorAll("a"), (link) => {
      const { x, width } = link.getBoundingClientRect();
      return { name: link.textContent, x, width };
    }).filter((link) => link.width > 0),
  );
}

for (const [visitor, label, path] of [
  ["signed-in", "Dashboard", "/dashboard"],
  ["signed-out", "Sign in", "/sign-in"],
] as const) {
  test(`a ${visitor} visitor sees "${label}" before Clerk loads and nothing moves`, async ({
    page,
  }) => {
    const hydrationErrors: string[] = [];
    page.on("console", (message) => {
      if (/hydrat/i.test(message.text())) hydrationErrors.push(message.text());
    });
    if (visitor === "signed-in") await signInAsOwner(page, await getOwnerId());
    const releaseClerk = await holdClerk(page);
    await page.goto(getPlatformUrl("/"), { waitUntil: "commit" });

    async function expectLabel() {
      for (const landmark of ["banner", "contentinfo"] as const) {
        const link = page
          .getByRole(landmark)
          .getByRole("link", { name: /^(Sign in|Dashboard)$/ });
        await expect(link).toHaveText(label);
        await expect(link).toHaveAttribute("href", path);
      }
    }

    await expectLabel();
    await page.evaluate(() => document.fonts.ready);
    const links = await getHeaderLinks(page);

    await releaseClerk();
    await page.waitForLoadState("networkidle");
    await expectLabel();
    expect(await getHeaderLinks(page)).toEqual(links);
    expect(hydrationErrors).toEqual([]);
  });
}

test("a stale sign-in cookie is corrected once Clerk loads", async ({
  page,
}) => {
  await page.addInitScript(() => {
    document.cookie = "__client_uat=1; path=/";
  });
  const releaseClerk = await holdClerk(page);
  await page.goto(getPlatformUrl("/"), { waitUntil: "commit" });
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Dashboard" })).toBeVisible();

  await releaseClerk();

  await expect(header.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(header.getByRole("link", { name: "Dashboard" })).toBeHidden();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the landing page links to sign-in", async ({ page }) => {
    await page.goto(getPlatformUrl("/"));

    const header = page.getByRole("banner");
    await expect(header.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/sign-in",
    );
    await expect(header.getByRole("link", { name: "Dashboard" })).toBeHidden();
  });
});
