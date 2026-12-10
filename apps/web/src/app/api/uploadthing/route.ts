import { env } from "@skateshop/env/server";
import { createRouteHandler } from "uploadthing/next";

import { uploadRouter } from "./core";

function getPreviewCallbackUrl() {
  const secret = env.VERCEL_AUTOMATION_BYPASS_SECRET;
  const deployment = env.VERCEL_URL;
  if (env.VERCEL_ENV !== "preview" || !secret || !deployment) {
    return undefined;
  }
  // Vercel Authentication blocks UploadThing's callback on previews unless it carries the bypass secret.
  const url = new URL("/api/uploadthing", `https://${deployment}`);
  url.searchParams.set("x-vercel-protection-bypass", secret);
  return url.toString();
}

const callbackUrl = getPreviewCallbackUrl();

export const { GET, POST } = createRouteHandler({
  router: uploadRouter,
  config: callbackUrl ? { callbackUrl } : undefined,
});
