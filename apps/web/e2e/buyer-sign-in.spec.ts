import { expect, test } from "@playwright/test";

test("the sign-in code field says which email the code went to", async ({
  page,
}) => {
  const email = `buyer-${Date.now()}@example.com`;
  await page.goto("/s/kickflip/account");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();

  const code = page.getByRole("textbox", { name: "Code" });
  await expect(code).toBeFocused();
  await expect(code).toHaveAccessibleDescription(new RegExp(email));

  await code.pressSequentially("000000");
  await expect(code).toHaveAccessibleDescription(
    new RegExp(`doesn't match.*${email}`),
  );
});
