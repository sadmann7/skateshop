import { expect, test } from "@playwright/test";

import { getOwnerId, getPlatformUrl, signInAsOwner } from "./helpers";

test("the new store form explains what's missing and flags a reserved subdomain as it's typed", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signInAsOwner(page, await getOwnerId());
  await page.goto(getPlatformUrl("/dashboard/new"));

  const name = page.getByLabel("Store name");
  const subdomain = page.getByLabel("Subdomain");
  await page.getByRole("button", { name: "Create store" }).click();

  await expect(page.getByText("Name your store.")).toBeVisible();
  await expect(page.getByText("Choose a subdomain.")).toBeVisible();
  await expect(
    page.getByText("Choose the country the store sells from."),
  ).toBeVisible();
  await expect(name).toBeFocused();
  await expect(page).toHaveURL(/\/dashboard\/new$/);

  await name.fill("Admin");
  await expect(subdomain).toHaveValue("admin");
  await expect(page.getByText("That subdomain is reserved.")).toBeVisible();
  await expect(subdomain).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Name your store.")).toBeHidden();

  await subdomain.fill("halfpipe-supply");
  await expect(page.getByText("That subdomain is reserved.")).toBeHidden();
  await expect(
    page.getByRole("complementary", { name: "New store summary" }),
  ).toContainText("halfpipe-supply.");
});
