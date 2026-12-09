import type { Domain } from "@opencoredev/domain-sdk";

import {
  claimVerifyAttempt,
  getStoreDomain,
  setStoreDomainVerified,
} from "@skateshop/db/domains";
import { resolveNs } from "node:dns/promises";
import { parse } from "tldts";

import { getDb } from "@/lib/db";
import { canRouteDomains, ensureDomainRoute } from "@/lib/domain-routes";
import {
  type DomainRecordRow,
  type DomainState,
  getDomainRecords,
  getDomains,
  getDomainState,
  isCloudflareNameservers,
} from "@/lib/domains";
import { getRootDomain } from "@/lib/tenancy";

export type StoreDomainStatus =
  | { kind: "unavailable" }
  | { kind: "none" }
  | {
      kind: "domain";
      hostname: string;
      state: DomainState | "unknown";
      isRecordedVerified: boolean;
      records: DomainRecordRow[];
      isCloudflare: boolean;
      url: string;
      checkedAt: number;
    };

export const verifyIntervalMs = 60_000;
const autoVerifyIntervalMs = 5 * 60_000;

const nameserverCache = new Map<
  string,
  { isCloudflare: boolean; at: number }
>();
const nameserverTtlMs = 10 * 60_000;

async function isOnCloudflare(hostname: string) {
  const zone = parse(hostname).domain ?? hostname;
  const cached = nameserverCache.get(zone);
  if (cached && Date.now() - cached.at < nameserverTtlMs) {
    return cached.isCloudflare;
  }

  let isCloudflare = false;
  try {
    const nameservers = await Promise.race([
      resolveNs(zone),
      new Promise<string[]>((resolve) => setTimeout(() => resolve([]), 2000)),
    ]);
    isCloudflare = isCloudflareNameservers(nameservers);
  } catch {}
  if (nameserverCache.size > 500) nameserverCache.clear();
  nameserverCache.set(zone, { isCloudflare, at: Date.now() });
  return isCloudflare;
}

function domainUrl(hostname: string) {
  const protocol = getRootDomain() === "localhost" ? "http" : "https";
  return `${protocol}://${hostname}`;
}

export async function checkStoreDomain(
  store: { id: string; slug: string },
  options: { isVerifyRequested?: boolean; canRecordVerification?: boolean },
): Promise<{ status: StoreDomainStatus; hasVerificationChanged: boolean }> {
  const domains = getDomains();
  if (!domains || !canRouteDomains()) {
    return { status: { kind: "unavailable" }, hasVerificationChanged: false };
  }

  const db = await getDb();
  const row = await getStoreDomain(db, store.id);
  if (!row) return { status: { kind: "none" }, hasVerificationChanged: false };

  await ensureDomainRoute(row.hostname, store.slug);

  let domain: Domain | null = null;
  try {
    domain = await domains.get(row.hostname);
    const routingReady = domain.records
      .filter((record) => record.purpose === "routing")
      .some((record) => record.status === "valid");
    if (
      domains.capabilities.explicitVerification &&
      getDomainState(domain) === "ownership"
    ) {
      const interval = options.isVerifyRequested
        ? verifyIntervalMs
        : routingReady
          ? autoVerifyIntervalMs
          : null;
      if (
        interval !== null &&
        (await claimVerifyAttempt(db, store.id, row.id, interval))
      ) {
        domain = await domains.verify(row.hostname);
      }
    }
  } catch (error) {
    console.error("Could not read the store's domain", error);
  }

  const state = domain ? getDomainState(domain) : "unknown";
  let hasVerificationChanged = false;
  let isRecordedVerified = row.verifiedAt !== null;
  if (options.canRecordVerification && state !== "unknown") {
    hasVerificationChanged = await setStoreDomainVerified(
      db,
      store.id,
      row.id,
      state === "active",
    );
    isRecordedVerified = state === "active";
  }

  return {
    status: {
      kind: "domain",
      hostname: row.hostname,
      state,
      isRecordedVerified,
      records: domain ? getDomainRecords(domain) : [],
      isCloudflare: await isOnCloudflare(row.hostname),
      url: domainUrl(row.hostname),
      checkedAt: Date.now(),
    },
    hasVerificationChanged,
  };
}
