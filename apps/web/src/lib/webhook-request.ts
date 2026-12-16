import { lookup as dnsLookup } from "node:dns";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP, type LookupFunction } from "node:net";

import { isPublicAddress } from "./webhook-url.ts";

export const maxResponseBytes = 1024;

const blockedMessage = "The URL leads to a private network address.";

export class BlockedAddressError extends Error {}

const checkedLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0);
    if (
      addresses.length === 0 ||
      !addresses.every((entry) => isPublicAddress(entry.address))
    ) {
      return callback(new BlockedAddressError(blockedMessage), "", 0);
    }
    if (options.all) return callback(null, addresses);
    const [first] = addresses;
    callback(null, first?.address ?? "", first?.family ?? 4);
  });
};

export function postWebhook(
  url: URL,
  headers: Record<string, string>,
  body: string,
  options: { allowPrivate: boolean; timeoutMs: number },
) {
  const isPrivateAllowed = options.allowPrivate;
  const literal = url.hostname.replace(/^\[(.*)\]$/, "$1");
  if (!isPrivateAllowed && isIP(literal) && !isPublicAddress(literal)) {
    return Promise.reject(new BlockedAddressError(blockedMessage));
  }
  const send = url.protocol === "https:" ? httpsRequest : httpRequest;
  return new Promise<{ statusCode: number; body: string }>(
    (resolve, reject) => {
      const request = send(
        url,
        {
          method: "POST",
          headers: {
            ...headers,
            "content-length": String(Buffer.byteLength(body)),
          },
          // The addresses are checked at connect time, so a second DNS answer can't point the request elsewhere.
          lookup: isPrivateAllowed ? undefined : checkedLookup,
          signal: AbortSignal.timeout(options.timeoutMs),
        },
        (response) => {
          const chunks: Buffer[] = [];
          let size = 0;
          const finish = () => {
            response.destroy();
            resolve({
              statusCode: response.statusCode ?? 0,
              body: Buffer.concat(chunks)
                .subarray(0, maxResponseBytes)
                .toString("utf8")
                .trim(),
            });
          };
          response.on("data", (chunk: Buffer) => {
            chunks.push(chunk);
            size += chunk.byteLength;
            if (size >= maxResponseBytes) finish();
          });
          response.on("end", finish);
          response.on("error", finish);
        },
      );
      request.on("error", reject);
      request.end(body);
    },
  );
}
