import { expect, type Page, test } from "@playwright/test";

import { getStoreSubdomainUrl } from "./helpers";

async function countRequestsAfterLoad(page: Page, url: string) {
  const documents: string[] = [];
  const refreshes: string[] = [];
  const actions: string[] = [];
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    const headers = request.headers();
    if (
      request.resourceType() === "document" &&
      request.frame() === page.mainFrame()
    ) {
      documents.push(request.url());
    } else if (headers["next-action"]) {
      actions.push(request.url());
    } else if (
      headers.rsc &&
      new URL(request.url()).pathname === new URL(page.url()).pathname
    ) {
      refreshes.push(request.url());
    }
  });

  await page.goto(url, { waitUntil: "load" });
  await expect(page.getByRole("main")).toBeVisible();
  await page.waitForTimeout(5_000);
  return { documents, refreshes, actions, errors };
}

for (const [name, url] of [
  ["path", "/s/kickflip"],
  ["subdomain", getStoreSubdomainUrl("kickflip", "/")],
] as const) {
  test(`a store home page on its ${name} settles after one load`, async ({
    page,
  }) => {
    const { documents, refreshes, actions, errors } =
      await countRequestsAfterLoad(page, url);

    const context = `Console errors:\n${errors.join("\n")}`;
    expect(documents, context).toHaveLength(1);
    expect(refreshes, context).toEqual([]);
    expect(actions, context).toEqual([]);
  });
}
