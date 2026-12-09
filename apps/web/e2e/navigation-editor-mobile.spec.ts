import { expect, test } from "@playwright/test";

import {
  createStoreWithProduct,
  getOwnerId,
  getPlatformUrl,
  removeStore,
  setStoreNavigation,
  signInAsOwner,
} from "./helpers";

const slug = "nav-editor-mobile-e2e";

test.use({ viewport: { width: 375, height: 812 } });

test.afterAll(async () => {
  await removeStore(slug);
});

test("adding a footer column on a phone opens the new column", async ({
  page,
}) => {
  const ownerId = await getOwnerId();
  const { storeId } = await createStoreWithProduct(slug, ownerId, ["en"]);
  await setStoreNavigation(storeId, {
    headerLinks: [],
    footerColumns: [
      {
        heading: "Shop",
        links: [{ label: "All products", targetKind: "path", url: "/" }],
      },
      {
        heading: "Help",
        links: [{ label: "Shipping", targetKind: "path", url: "/shipping" }],
      },
    ],
    socialLinks: [],
  });

  await signInAsOwner(page, ownerId);
  await page.goto(getPlatformUrl(`/dashboard/${slug}/storefront/navigation`));
  await expect(page.getByRole("button", { name: /^Help/ })).toBeVisible();

  await page.getByRole("button", { name: "Add column" }).click();

  const dialog = page.getByRole("dialog", { name: "Footer column" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Heading")).toHaveValue("");
  await expect(dialog.getByText("No links in this column yet.")).toBeVisible();

  await dialog.getByLabel("Heading").fill("About");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("button", { name: /^Help/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^About/ })).toBeVisible();
});
