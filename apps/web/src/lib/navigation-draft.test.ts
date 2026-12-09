import type { OwnerNavigation } from "@skateshop/db/navigation";

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { createFooterColumn, toInitialDraft } from "./navigation-draft.ts";

function savedColumn(
  heading: string,
): OwnerNavigation["footerColumns"][number] {
  return { heading, headingLabels: {}, links: [] };
}

const saved: OwnerNavigation = {
  headerLinks: [],
  footerColumns: [
    savedColumn("Shop"),
    savedColumn("Help"),
    savedColumn("About"),
  ],
  socialLinks: [],
  targets: { pages: [], collections: [], products: [] },
};

describe("createFooterColumn", () => {
  test("never reuses the key of a saved column", () => {
    const draft = toInitialDraft(saved);
    const savedKeys = new Set(draft.footerColumns.map((column) => column.key));
    assert.equal(savedKeys.size, saved.footerColumns.length);

    for (let index = 0; index < 5; index++) {
      const { key } = createFooterColumn();
      assert.ok(!savedKeys.has(key), `${key} is already a saved column`);
      savedKeys.add(key);
    }
  });
});
