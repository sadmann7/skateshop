import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import { clientVariables } from "./client.ts";
import { e2eVariables } from "./e2e.ts";
import { serverVariables } from "./server.ts";

test("apps/web/.env.example lists exactly the schema's variables", async () => {
  const example = await readFile(
    new URL("../../../apps/web/.env.example", import.meta.url),
    "utf8",
  );
  const listed: string[] = [...example.matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map(
    (match) => match[1] ?? "",
  );
  assert.deepEqual(
    listed.sort((a, b) => a.localeCompare(b)),
    [...serverVariables, ...clientVariables, ...e2eVariables].sort((a, b) =>
      a.localeCompare(b),
    ),
  );
  assert.equal(new Set(listed).size, listed.length);
});
