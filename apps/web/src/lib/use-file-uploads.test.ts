import assert from "node:assert/strict";
import { test } from "node:test";

import { getFileUploads, startFileUpload } from "./use-file-uploads.ts";

async function progressAfter(reported: number) {
  const scope = `progress-${reported}`;
  const file = new File(["x"], "deck.jpg", { type: "image/jpeg" });
  let release: (() => void) | undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const upload = startFileUpload(
    scope,
    file,
    async ({ onProgress }) => {
      onProgress(reported);
      await held;
      return { value: "saved" };
    },
    "The upload failed.",
  );
  const state = getFileUploads(scope).get(file);
  release?.();
  await upload;
  return state;
}

test("upload progress never reads above 100%", async () => {
  assert.deepEqual(await progressAfter(100.6), {
    status: "uploading",
    progress: 100,
  });
});

test("upload progress never reads below 0%", async () => {
  assert.deepEqual(await progressAfter(-3), {
    status: "uploading",
    progress: 0,
  });
});

test("upload progress starts at 0% when a size can't be measured", async () => {
  assert.deepEqual(await progressAfter(Number.NaN), {
    status: "uploading",
    progress: 0,
  });
});

test("upload progress rounds to whole percents", async () => {
  assert.deepEqual(await progressAfter(47.4), {
    status: "uploading",
    progress: 47,
  });
});
