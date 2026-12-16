import { BlockList, isIP } from "node:net";

export const maxWebhookUrlLength = 2048;

const privateRanges = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const) {
  privateRanges.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [
  ["::", 127],
  ["64:ff9b::", 96],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  privateRanges.addSubnet(network, prefix, "ipv6");
}

function unbracket(hostname: string) {
  return hostname.replace(/^\[(.*)\]$/, "$1");
}

/** Tells whether an address can be reached on the public internet, so deliveries can't be pointed at the platform's own network. */
export function isPublicAddress(address: string) {
  const host = unbracket(address);
  const family = isIP(host);
  if (family === 0) return false;
  if (family === 6 && host.toLowerCase().startsWith("::ffff:")) {
    const mapped = host.slice(7);
    if (isIP(mapped) === 4) return isPublicAddress(mapped);
  }
  return !privateRanges.check(host, family === 4 ? "ipv4" : "ipv6");
}

const localHostnames = new Set(["localhost", "127.0.0.1", "[::1]"]);

export type WebhookUrlResult = { url: string } | { error: string };

export function parseWebhookUrl(
  input: string,
  { allowPrivate }: { allowPrivate: boolean },
): WebhookUrlResult {
  const value = input.trim();
  if (!value) return { error: "Enter the URL that should receive events." };
  if (value.length > maxWebhookUrlLength) {
    return { error: "Use a URL of up to 2,048 characters." };
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { error: "Enter a full URL, starting with https://." };
  }
  if (url.username || url.password) {
    return { error: "Leave the user name and password out of the URL." };
  }
  const isLocal = localHostnames.has(url.hostname);
  if (url.protocol !== "https:" && !(allowPrivate && isLocal)) {
    return { error: "Use an https:// URL." };
  }
  const host = unbracket(url.hostname);
  if (!allowPrivate && (isLocal || (isIP(host) && !isPublicAddress(host)))) {
    return { error: "Use a URL on the public internet." };
  }
  url.hash = "";
  return { url: url.toString() };
}
