import {
  createDomainClient,
  type Domain,
  type DomainClient,
  type DomainProvider,
  DomainSdkError,
  normalizeHostname,
} from "@opencoredev/domain-sdk";
import { memoryProvider } from "@opencoredev/domain-sdk/testing";
import { vercel } from "@opencoredev/domain-sdk/vercel";
import { parse } from "tldts";

type Env = Record<string, string | undefined>;

export const localActivationMs = 30_000;

const localTargets = { cname: "cname.vercel-dns.com", ipv4: "76.76.21.21" };

// The memory provider forgets domains when the dev server restarts, so a
// lookup re-adds them instead of reporting them gone.
export function createLocalProvider(
  options: { activationDelayMs?: number } = {},
): DomainProvider {
  const removed = new Set<string>();
  const memory = memoryProvider({
    activationDelayMs: options.activationDelayMs,
    records: (hostname) => [
      isApexDomain(hostname)
        ? {
            type: "A",
            name: hostname,
            value: localTargets.ipv4,
            purpose: "routing",
            required: true,
            status: "pending",
          }
        : {
            type: "CNAME",
            name: hostname,
            value: localTargets.cname,
            purpose: "routing",
            required: true,
            status: "pending",
          },
    ],
  });
  return {
    id: memory.id,
    capabilities: memory.capabilities,
    list: memory.list,
    verify: memory.verify,
    async add(input, context) {
      removed.delete(input.hostname);
      return memory.add(input, context);
    },
    async remove(input, context) {
      removed.add(input.hostname);
      return memory.remove(input, context);
    },
    async get(input, context) {
      try {
        return await memory.get(input, context);
      } catch (error) {
        if (
          error instanceof DomainSdkError &&
          error.code === "DOMAIN_NOT_FOUND" &&
          !removed.has(input.hostname)
        ) {
          return memory.add(input, context);
        }
        throw error;
      }
    },
  };
}

/** Picks the domain provider for this environment: Vercel when its token is set, memory in development, and none otherwise. */
export function createDomains(env: Env = process.env): DomainClient | null {
  const token = env.VERCEL_TOKEN;
  if (token) {
    const projectId = env.VERCEL_PROJECT_ID;
    if (!projectId) throw new Error("VERCEL_PROJECT_ID is not set.");
    return createDomainClient({
      provider: vercel({ token, projectId, teamId: env.VERCEL_TEAM_ID }),
    });
  }
  if (
    env.NODE_ENV === "production" ||
    env.VERCEL_ENV === "production" ||
    env.VERCEL_ENV === "preview"
  ) {
    return null;
  }
  return createDomainClient({
    provider: createLocalProvider({ activationDelayMs: localActivationMs }),
  });
}

const globalForDomains = globalThis as { domains?: DomainClient | null };

export function getDomains() {
  if (globalForDomains.domains === undefined) {
    globalForDomains.domains = createDomains();
  }
  return globalForDomains.domains;
}

export type DomainInputError = "invalid" | "platform";

export function getReservedDomainZones(
  rootDomain: string,
  env: Env = process.env,
) {
  const zones = (env.RESERVED_DOMAIN_ZONES ?? "").split(",").flatMap((zone) => {
    const value = zone.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
    if (!value) return [];
    try {
      return [normalizeHostname(value)];
    } catch {
      return [];
    }
  });
  const rootZone = parse(rootDomain).domain;
  return rootZone ? [rootZone, ...zones] : zones;
}

// Vercel attaches a hostname under any zone the team owns without asking for
// proof, so a store could otherwise take a subdomain of the team's domains.
/** Reads the hostname an owner typed, accepting a pasted URL. */
export function parseDomainInput(
  input: string,
  rootDomain: string,
  reservedZones: string[] = getReservedDomainZones(rootDomain),
): { hostname: string; error?: never } | { error: DomainInputError } {
  let value = input.trim().toLowerCase();
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  value = value.replace(/[/?#].*$/, "");

  let hostname: string;
  try {
    hostname = normalizeHostname(value);
  } catch {
    return { error: "invalid" };
  }

  const parsed = parse(hostname);
  if (!parsed.isIcann || !parsed.domain || parsed.isIp) {
    return { error: "invalid" };
  }
  if (
    hostname === rootDomain ||
    hostname.endsWith(`.${rootDomain}`) ||
    parsed.domain === "vercel.app" ||
    reservedZones.some(
      (zone) => hostname === zone || hostname.endsWith(`.${zone}`),
    )
  ) {
    return { error: "platform" };
  }
  return { hostname };
}

export function isApexDomain(hostname: string) {
  return parse(hostname).domain === hostname;
}

export interface DomainRecordRow {
  type: string;
  name: string;
  value: string;
  purpose: "routing" | "ownership";
  isValid: boolean;
}

function relativeName(name: string, hostname: string) {
  const zone = parse(hostname).domain ?? hostname;
  if (name === zone) return "@";
  return name.endsWith(`.${zone}`) ? name.slice(0, -zone.length - 1) : name;
}

// Vercel recommends both a CNAME and A records for every hostname. Owners see
// one: a CNAME for a subdomain, and A records for an apex domain, since an
// apex can't hold a CNAME at most DNS hosts.
export function getDomainRecords(domain: Domain): DomainRecordRow[] {
  const routing = domain.records.filter(
    (record) => record.purpose === "routing",
  );
  const preferredType = isApexDomain(domain.hostname) ? "A" : "CNAME";
  const preferred = routing.filter((record) => record.type === preferredType);
  const candidates = preferred.length > 0 ? preferred : routing;
  const required = candidates.filter((record) => record.required);
  const shown = (required.length > 0 ? required : candidates).slice(0, 2);

  const ownership = domain.records.filter(
    (record) => record.purpose === "ownership",
  );

  return [
    ...shown.map((record) => ({
      type: record.type,
      name: relativeName(record.name, domain.hostname),
      value: record.value,
      purpose: "routing" as const,
      isValid: record.status === "valid",
    })),
    ...ownership.map((record) => ({
      type: record.type,
      name: relativeName(record.name, domain.hostname),
      value: record.value,
      purpose: "ownership" as const,
      isValid: record.status === "valid",
    })),
  ];
}

export type DomainState = "active" | "pending" | "ownership" | "failed";

export function getDomainState(domain: Pick<Domain, "status">): DomainState {
  switch (domain.status) {
    case "active":
      return "active";
    case "pending_verification":
      return "ownership";
    case "failed":
      return "failed";
    default:
      return "pending";
  }
}

export function isCloudflareNameservers(nameservers: string[]) {
  return nameservers.some((nameserver) =>
    nameserver.toLowerCase().replace(/\.$/, "").endsWith(".ns.cloudflare.com"),
  );
}

export type DomainErrorKind =
  | "conflict"
  | "rate-limited"
  | "invalid"
  | "unavailable";

export function getDomainErrorKind(error: unknown): DomainErrorKind {
  if (!(error instanceof DomainSdkError)) return "unavailable";
  switch (error.code) {
    case "DOMAIN_CONFLICT":
      return "conflict";
    case "RATE_LIMITED":
      return "rate-limited";
    case "INVALID_HOSTNAME":
      return "invalid";
    default:
      return "unavailable";
  }
}
