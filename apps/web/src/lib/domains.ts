import {
  createDomainClient,
  type DnsRecord,
  type Domain,
  type DomainClient,
  type DomainProvider,
  type DomainProviderCapabilities,
  type DomainStatus,
  DomainSdkError,
  normalizeHostname,
} from "@opencoredev/domain-sdk";
import { bunny } from "@opencoredev/domain-sdk/bunny";
import { cloudflareSaaS } from "@opencoredev/domain-sdk/cloudflare";
import { netlify } from "@opencoredev/domain-sdk/netlify";
import { railway } from "@opencoredev/domain-sdk/railway";
import { render } from "@opencoredev/domain-sdk/render";
import { memoryProvider } from "@opencoredev/domain-sdk/testing";
import { vercel } from "@opencoredev/domain-sdk/vercel";
import { parse } from "tldts";
import * as z from "zod";

type Env = Record<string, string | undefined>;

export const localActivationMs = 30_000;

const required = z.string().trim().min(1);

interface LocalSimulation {
  records: (hostname: string) => DnsRecord[];
  initialStatus?: DomainStatus;
  capabilities?: Partial<DomainProviderCapabilities>;
}

interface ProviderDefinition<Schema extends z.ZodObject> {
  name: string;
  credential: keyof z.infer<Schema> & string;
  schema: Schema;
  create: (env: z.infer<Schema>) => DomainProvider;
  local?: (env: Env) => LocalSimulation;
}

function defineProvider<Schema extends z.ZodObject>(
  definition: ProviderDefinition<Schema>,
) {
  return definition;
}

function routingRecord(
  type: string,
  hostname: string,
  value: string,
): DnsRecord {
  return {
    type,
    name: hostname,
    value,
    purpose: "routing",
    required: true,
    status: "pending",
  };
}

export const domainProviders = {
  vercel: defineProvider({
    name: "Vercel",
    credential: "VERCEL_TOKEN",
    schema: z.object({
      VERCEL_TOKEN: required,
      VERCEL_PROJECT_ID: required,
      VERCEL_TEAM_ID: required.optional(),
    }),
    create: (env) =>
      vercel({
        token: env.VERCEL_TOKEN,
        projectId: env.VERCEL_PROJECT_ID,
        teamId: env.VERCEL_TEAM_ID,
      }),
    // Vercel's default targets. A connected project returns its own from the API.
    local: () => ({
      records: (hostname) => [
        isApexDomain(hostname)
          ? routingRecord("A", hostname, "76.76.21.21")
          : routingRecord("CNAME", hostname, "cname.vercel-dns.com"),
      ],
    }),
  }),
  cloudflare: defineProvider({
    name: "Cloudflare",
    credential: "CLOUDFLARE_API_TOKEN",
    schema: z.object({
      CLOUDFLARE_API_TOKEN: required,
      CLOUDFLARE_ZONE_ID: required,
      CLOUDFLARE_CNAME_TARGET: required,
    }),
    create: (env) =>
      cloudflareSaaS({
        apiToken: env.CLOUDFLARE_API_TOKEN,
        zoneId: env.CLOUDFLARE_ZONE_ID,
        cnameTarget: env.CLOUDFLARE_CNAME_TARGET,
      }),
    local: (env) => {
      const target = env.CLOUDFLARE_CNAME_TARGET?.trim();
      if (!target) {
        throw new Error(
          "DOMAIN_PROVIDER=cloudflare needs CLOUDFLARE_CNAME_TARGET, which is not set.",
        );
      }
      return {
        initialStatus: "pending_verification",
        capabilities: { apexDomains: false, explicitVerification: false },
        records: (hostname) => [
          routingRecord("CNAME", hostname, target),
          {
            type: "TXT",
            name: `_cf-custom-hostname.${hostname}`,
            value: "00000000-0000-0000-0000-000000000000",
            purpose: "ownership",
            required: true,
            status: "pending",
          },
          {
            type: "TXT",
            name: `_acme-challenge.${hostname}`,
            value: "local-certificate-challenge",
            purpose: "certificate",
            required: true,
            status: "pending",
          },
        ],
      };
    },
  }),
  netlify: defineProvider({
    name: "Netlify",
    credential: "NETLIFY_AUTH_TOKEN",
    schema: z.object({
      NETLIFY_AUTH_TOKEN: required,
      NETLIFY_SITE_ID: required,
    }),
    create: (env) =>
      netlify({
        accessToken: env.NETLIFY_AUTH_TOKEN,
        siteId: env.NETLIFY_SITE_ID,
      }),
  }),
  render: defineProvider({
    name: "Render",
    credential: "RENDER_API_KEY",
    schema: z.object({
      RENDER_API_KEY: required,
      RENDER_SERVICE_ID: required,
    }),
    create: (env) =>
      render({ apiKey: env.RENDER_API_KEY, serviceId: env.RENDER_SERVICE_ID }),
  }),
  railway: defineProvider({
    name: "Railway",
    credential: "RAILWAY_API_TOKEN",
    schema: z.object({
      RAILWAY_API_TOKEN: required,
      RAILWAY_PROJECT_ID: required,
      RAILWAY_ENVIRONMENT_ID: required,
      RAILWAY_SERVICE_ID: required,
    }),
    create: (env) =>
      railway({
        token: env.RAILWAY_API_TOKEN,
        projectId: env.RAILWAY_PROJECT_ID,
        environmentId: env.RAILWAY_ENVIRONMENT_ID,
        serviceId: env.RAILWAY_SERVICE_ID,
      }),
  }),
  bunny: defineProvider({
    name: "bunny.net",
    credential: "BUNNY_API_KEY",
    schema: z.object({
      BUNNY_API_KEY: required,
      BUNNY_PULL_ZONE_ID: required,
    }),
    create: (env) =>
      bunny({ apiKey: env.BUNNY_API_KEY, pullZoneId: env.BUNNY_PULL_ZONE_ID }),
  }),
};

export type DomainProviderId = keyof typeof domainProviders;

const providerIds = Object.keys(domainProviders) as DomainProviderId[];

function isProviderId(value: string): value is DomainProviderId {
  return Object.hasOwn(domainProviders, value);
}

function presentEnv(env: Env) {
  return Object.fromEntries(
    Object.entries(env).filter(([, value]) => value?.trim()),
  );
}

export function getDomainProviderId(env: Env = process.env): DomainProviderId {
  const value = env.DOMAIN_PROVIDER?.trim().toLowerCase() || "vercel";
  if (!isProviderId(value)) {
    throw new Error(
      `DOMAIN_PROVIDER must be one of ${providerIds.join(", ")}, not "${value}".`,
    );
  }
  return value;
}

export function getDomainProviderName(env: Env = process.env) {
  return domainProviders[getDomainProviderId(env)].name;
}

function parseProviderEnv<Schema extends z.ZodObject>(
  id: DomainProviderId,
  definition: ProviderDefinition<Schema>,
  env: Env,
) {
  const result = definition.schema.safeParse(presentEnv(env));
  if (result.success) return result.data;
  const missing = [
    ...new Set(result.error.issues.map((issue) => String(issue.path[0]))),
  ];
  throw new Error(
    `DOMAIN_PROVIDER=${id} needs ${missing.join(", ")}, which ${
      missing.length === 1 ? "is" : "are"
    } not set.`,
  );
}

function isDeployed(env: Env) {
  return (
    env.NODE_ENV === "production" ||
    env.VERCEL_ENV === "production" ||
    env.VERCEL_ENV === "preview"
  );
}

// The memory provider forgets domains when the dev server restarts, so a
// lookup re-adds them instead of reporting them gone.
export function createLocalProvider(
  options: { activationDelayMs?: number; simulation?: LocalSimulation } = {},
): DomainProvider {
  const simulation =
    options.simulation ?? domainProviders.vercel.local({});
  const removed = new Set<string>();
  const memory = memoryProvider({
    activationDelayMs: options.activationDelayMs,
    initialStatus: simulation.initialStatus,
    records: simulation.records,
  });
  return {
    id: memory.id,
    capabilities: { ...memory.capabilities, ...simulation.capabilities },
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

// Without the provider's credentials, local runs keep domains in memory and
// deployments turn custom domains off, unless DOMAIN_PROVIDER asks for one.
export function createDomains(env: Env = process.env): DomainClient | null {
  const id = getDomainProviderId(env);
  const definition: ProviderDefinition<z.ZodObject> = domainProviders[id];
  if (env[definition.credential]?.trim()) {
    return createDomainClient({
      provider: definition.create(parseProviderEnv(id, definition, env)),
    });
  }
  if (isDeployed(env)) {
    if (env.DOMAIN_PROVIDER?.trim()) parseProviderEnv(id, definition, env);
    return null;
  }
  if (!definition.local) parseProviderEnv(id, definition, env);
  return createDomainClient({
    provider: createLocalProvider({
      activationDelayMs: localActivationMs,
      simulation: definition.local?.(env),
    }),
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
  purpose: "routing" | "ownership" | "certificate";
  isValid: boolean;
}

function relativeName(name: string, hostname: string) {
  const zone = parse(hostname).domain ?? hostname;
  if (name === zone) return "@";
  return name.endsWith(`.${zone}`) ? name.slice(0, -zone.length - 1) : name;
}

// Providers can recommend both a CNAME and A records for a hostname. Owners see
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

  const proof = domain.records.filter(
    (record) =>
      record.purpose === "ownership" || record.purpose === "certificate",
  );

  return [
    ...shown.map((record) => ({
      type: record.type,
      name: relativeName(record.name, domain.hostname),
      value: record.value,
      purpose: "routing" as const,
      isValid: record.status === "valid",
    })),
    ...proof.map((record) => ({
      type: record.type,
      name: relativeName(record.name, domain.hostname),
      value: record.value,
      purpose: record.purpose as "ownership" | "certificate",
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

// Cloudflare's add() reports its own origin misconfiguration as a conflict, so
// the wrapped cause decides.
export function getDomainErrorKind(error: unknown): DomainErrorKind {
  if (!(error instanceof DomainSdkError)) return "unavailable";
  if (
    error.cause instanceof DomainSdkError &&
    error.cause.code === "INVALID_CONFIGURATION"
  ) {
    return "unavailable";
  }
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
