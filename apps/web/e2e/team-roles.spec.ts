import { createClerkClient } from "@clerk/backend";
import { expect, type Page, test } from "@playwright/test";
import { placeholderOwnerId } from "@skateshop/db/seed";
import { readFileSync } from "node:fs";
import path from "node:path";

import { getRunUserEmail } from "./clerk-test-users";
import {
  addStoreMember,
  clearStoreTeam,
  deleteOrders,
  getOrderNoteAuthors,
  getPlatformUrl,
  getStoreAccessState,
  insertPaidOrders,
  setDemoStoreOwner,
  signInAsOwner,
} from "./helpers";

const store = "kickflip";
const storeName = "Kickflip Supply";
const dashboard = `/dashboard/${store}`;

const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
const people = { owner: "", admin: "", staff: "" };
const staffEmail = getRunUserEmail("team-staff");
const orderIds: string[] = [];

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  for (const role of ["owner", "admin", "staff"] as const) {
    const user = await clerk.users.createUser({
      emailAddress: [
        role === "staff" ? staffEmail : getRunUserEmail(`team-${role}`),
      ],
      firstName: { owner: "Olive", admin: "Ada", staff: "Sam" }[role],
      lastName: "Tester",
      skipPasswordRequirement: true,
    });
    people[role] = user.id;
  }
  await setDemoStoreOwner(store, people.owner);
  await addStoreMember(store, people.admin, "admin");
  const { storeId } = await getStoreAccessState(store);
  orderIds.push(
    ...(await insertPaidOrders(storeId, "acct_e2e_team_roles", [new Date()])),
  );
});

test.afterAll(async () => {
  await deleteOrders(orderIds);
  await clearStoreTeam(store);
  await setDemoStoreOwner(store, placeholderOwnerId);
});

function readActionIds() {
  const manifest = JSON.parse(
    readFileSync(
      path.join(
        import.meta.dirname,
        "../.next/dev/server/server-reference-manifest.json",
      ),
      "utf8",
    ),
  ) as {
    node: Record<string, { filename: string; exportedName: string }>;
  };
  return (file: string, name: string) => {
    const entry = Object.entries(manifest.node).find(
      ([, action]) =>
        action.filename.endsWith(file) && action.exportedName === name,
    );
    if (!entry) throw new Error(`No server action ${name} in ${file}.`);
    return entry[0];
  };
}

async function callAction(
  page: Page,
  route: string,
  actionId: string,
  args: unknown[],
  form?: Record<string, string>,
) {
  await page.goto(getPlatformUrl(route));
  return page.evaluate(
    async ({ actionId, args, form }) => {
      const headers: Record<string, string> = {
        "Next-Action": actionId,
        Accept: "text/x-component",
      };
      let body: BodyInit;
      if (form) {
        const data = new FormData();
        for (const [key, value] of Object.entries(form)) {
          data.append(`_1_${key}`, value);
        }
        data.append("0", JSON.stringify([...args, "$K1"]));
        body = data;
      } else {
        headers["Content-Type"] = "text/plain;charset=UTF-8";
        body = JSON.stringify(args);
      }
      const response = await fetch(location.pathname, {
        method: "POST",
        headers,
        body,
      });
      return { status: response.status, text: await response.text() };
    },
    { actionId, args, form },
  );
}

async function expectNotFound(page: Page, route: string) {
  await page.goto(getPlatformUrl(route));
  await expect(
    page.getByRole("heading", { name: /could not be found/i }),
    route,
  ).toBeVisible();
}

test("the team page names people whose details haven't synced from Clerk", async ({
  page,
}) => {
  await signInAsOwner(page, people.owner);
  await page.goto(getPlatformUrl(`${dashboard}/settings/team`));
  const members = page.getByRole("region", { name: "Members" });
  await expect(
    members.getByRole("listitem").filter({ hasText: "(you)" }),
  ).toContainText(/Olive Tester \(you\).*\+clerk_test@example\.com/);
  await expect(
    members.getByRole("listitem").filter({ hasText: "Team member" }),
  ).toHaveCount(1);
  await expect(members).not.toContainText("Former member");
});

test("an owner invites staff by email, and the new member sees only their part of the dashboard", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  await signInAsOwner(page, people.owner);
  await page.goto(getPlatformUrl(`${dashboard}/settings/team`));
  await page.getByRole("button", { name: "Invite" }).click();
  const dialog = page.getByRole("dialog", { name: "Invite someone" });
  await dialog.getByLabel("Email").fill(staffEmail);
  await expect(dialog.getByRole("combobox", { name: "Role" })).toHaveText(
    "Staff",
  );
  await dialog.getByRole("button", { name: "Send invite" }).click();
  const link = page.getByText(/\/invite\//);
  await expect(link).toBeVisible();
  const inviteUrl = (await link.textContent()) ?? "";
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText(staffEmail)).toBeVisible();

  const staffContext = await browser.newContext();
  const staffPage = await staffContext.newPage();
  await signInAsOwner(staffPage, people.staff);
  await staffPage.goto(inviteUrl);
  await staffPage
    .getByRole("button", { name: `Join ${storeName}` })
    .click({ timeout: 30_000 });
  await staffPage.waitForURL(getPlatformUrl(`${dashboard}/orders`));

  const nav = staffPage.getByRole("navigation", { name: "Store" }).first();
  for (const label of [
    "Products",
    "Inventory",
    "Collections",
    "Orders",
    "Customers",
    "Reviews",
  ]) {
    await expect(nav.getByRole("link", { name: label })).toBeVisible();
  }
  for (const label of [
    "Overview",
    "Analytics",
    "Discounts",
    "Gift cards",
    "Storefront",
    "Shipping",
    "Payments",
    "Settings",
  ]) {
    await expect(nav.getByRole("link", { name: label })).toHaveCount(0);
  }

  await staffPage.goto(getPlatformUrl("/dashboard"));
  const card = staffPage.getByRole("listitem").filter({ hasText: storeName });
  await expect(card).toContainText("Your role: Staff");
  await expect(card.getByText("Net sales, 30 days")).toHaveCount(0);
  await staffContext.close();
});

test("staff and admins get a 404 on owner-only pages", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  await signInAsOwner(page, people.staff);
  await page.goto(getPlatformUrl(`${dashboard}/orders`));
  await expect(page.getByRole("heading", { name: "Orders" })).toBeVisible();
  for (const route of [
    "/payments",
    "/analytics",
    "/discounts",
    "/settings/general",
    "/settings/team",
    "/settings/domain",
    "/settings/developers",
    "/settings/developers/api-keys",
  ]) {
    await expectNotFound(page, `${dashboard}${route}`);
  }
  const staffSession = await page.request.post(
    getPlatformUrl(`${dashboard}/payments/session`),
    { headers: { origin: getPlatformUrl() } },
  );
  expect(staffSession.status()).toBe(404);

  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  await signInAsOwner(adminPage, people.admin);
  for (const route of [
    "/payments",
    "/settings/domain",
    "/settings/developers",
    "/settings/developers/api-keys",
    "/settings/developers/webhooks",
  ]) {
    await expectNotFound(adminPage, `${dashboard}${route}`);
  }
  const adminSession = await adminPage.request.post(
    getPlatformUrl(`${dashboard}/payments/session`),
    { headers: { origin: getPlatformUrl() } },
  );
  expect(adminSession.status()).toBe(404);

  await adminPage.goto(getPlatformUrl(`${dashboard}/settings/general`));
  await expect(adminPage.getByLabel("Store name")).toBeVisible();
  await expect(adminPage.getByRole("button", { name: /archive/i })).toHaveCount(
    0,
  );
  await adminPage.goto(getPlatformUrl(`${dashboard}/settings/team`));
  await expect(adminPage.getByRole("button", { name: "Invite" })).toBeVisible();

  await adminPage.goto(getPlatformUrl(dashboard));
  await expect(
    adminPage.getByText("Only the store's owner sees this"),
  ).toBeVisible();
  await adminContext.close();
});

test("owner-only server actions refuse staff and admins", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const [orderId] = orderIds;
  if (!orderId) throw new Error("The test order wasn't made.");
  await addStoreMember(store, people.staff, "staff");
  const before = await getStoreAccessState(store);

  for (const role of ["staff", "admin"] as const) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await signInAsOwner(page, people[role]);
    for (const route of [
      "/settings/general",
      "/settings/team",
      "/settings/domain",
      "/settings/developers/api-keys",
      `/orders/${orderId}`,
    ]) {
      await page.goto(getPlatformUrl(`${dashboard}${route}`));
    }
    const actionId = readActionIds();

    const note = `Packed by ${role}`;
    const allowed = await callAction(
      page,
      `${dashboard}/orders/${orderId}`,
      actionId("orders/note-actions.ts", "addOrderNoteAction"),
      [store, orderId, {}],
      { note },
    );
    expect(allowed.status).toBe(200);
    expect(await getOrderNoteAuthors(orderId)).toContainEqual({
      userId: people[role],
      body: note,
    });

    await callAction(
      page,
      `${dashboard}/settings/general`,
      actionId("settings/actions.ts", "archiveStoreAction"),
      [store, {}],
    );
    await callAction(
      page,
      `${dashboard}/settings/team`,
      actionId("settings/team/actions.ts", "transferOwnershipAction"),
      [store, people[role]],
    );
    await callAction(
      page,
      `${dashboard}/settings/developers/api-keys`,
      actionId("api-keys/actions.ts", "createApiKeyAction"),
      [store, {}],
      { name: `Key from ${role}`, scopes: "products:read" },
    );
    await callAction(
      page,
      `${dashboard}/settings/domain`,
      actionId("settings/domain-actions.ts", "addDomainAction"),
      [store, {}],
      { hostname: `${role}.example.com` },
    );
    if (role === "staff") {
      await callAction(
        page,
        `${dashboard}/settings/team`,
        actionId("settings/team/actions.ts", "inviteMemberAction"),
        [store, {}],
        { email: getRunUserEmail("team-sneaky"), role: "admin" },
      );
    }

    const after = await getStoreAccessState(store);
    expect(after.ownerId).toBe(people.owner);
    expect(after.isArchived).toBe(false);
    expect(after.apiKeyNames).toEqual(before.apiKeyNames);
    expect(after.domains).toEqual(before.domains);
    expect(after.inviteEmails).not.toContain(getRunUserEmail("team-sneaky"));
    await context.close();
  }
});
