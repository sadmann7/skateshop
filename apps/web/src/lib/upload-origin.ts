import { env } from "@skateshop/env/server";

export function getUploadthingAppId() {
  const token = env.UPLOADTHING_TOKEN;
  if (!token) return null;
  try {
    const { appId } = JSON.parse(Buffer.from(token, "base64").toString("utf8"));
    return typeof appId === "string" && appId.length > 0
      ? appId.toLowerCase()
      : null;
  } catch {
    return null;
  }
}

export function getUploadImageOrigin() {
  const appId = getUploadthingAppId();
  return appId ? `https://${appId}.ufs.sh` : null;
}
