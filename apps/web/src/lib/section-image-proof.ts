import { env } from "@skateshop/env/server";
import { createHmac, timingSafeEqual } from "node:crypto";

function getSigningSecret() {
  const secret = env.UPLOADTHING_TOKEN ?? env.CLERK_SECRET_KEY ?? "";
  if (!secret) {
    throw new Error("Missing signing secret for section image proofs.");
  }
  return secret;
}

function buildPayload(storeId: string, url: string, key: string) {
  return `${storeId}\0${url}\0${key}`;
}

export function getSectionImageProofKey(url: string, key: string) {
  return `${url}\0${key}`;
}

export function signSectionImageUpload(
  storeId: string,
  url: string,
  key: string,
) {
  return createHmac("sha256", getSigningSecret())
    .update(buildPayload(storeId, url, key))
    .digest("base64url");
}

export function verifySectionImageUpload(
  storeId: string,
  url: string,
  key: string,
  proof: string | undefined,
) {
  if (!proof) return false;
  const expected = signSectionImageUpload(storeId, url, key);
  const actualBuf = Buffer.from(proof, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}
