import { env as serverEnv } from "@skateshop/env/server";
import { createClient, parseConnectionString } from "@vercel/edge-config";

type Env = Record<string, string | undefined>;

// Edge Config keys allow only letters, digits, `_` and `-`, and hostnames
// never contain `_`, so swapping dots for it can't make two hostnames collide.
// Production and previews share one Edge Config, so each keeps its own keys.
export function getDomainRouteKey(hostname: string, env: Env = serverEnv) {
  const scope = env.VERCEL_ENV ?? "development";
  return `domain_${scope}_${hostname.replaceAll(".", "_")}`;
}

export interface DomainRouteStore {
  read(key: string): Promise<string | undefined>;
  write(key: string, slug: string | null): Promise<void>;
}

const globalForRoutes = globalThis as {
  localDomainRoutes?: Map<string, string>;
};

// The proxy and the server actions run in one process locally, so a map on
// `globalThis` is enough. It's empty after a restart until the dashboard
// writes the route again.
export function createLocalRouteStore(): DomainRouteStore {
  globalForRoutes.localDomainRoutes ??= new Map();
  const routes = globalForRoutes.localDomainRoutes;
  return {
    async read(key) {
      return routes.get(key);
    },
    async write(key, slug) {
      if (slug === null) routes.delete(key);
      else routes.set(key, slug);
    },
  };
}

export function createEdgeConfigRouteStore(
  connectionString: string,
  env: Env,
  fetcher: typeof fetch = fetch,
): DomainRouteStore {
  const client = createClient(connectionString);
  const connection = parseConnectionString(connectionString);
  return {
    async read(key) {
      const value = await client.get<string>(key);
      return typeof value === "string" ? value : undefined;
    },
    async write(key, slug) {
      const token = env.VERCEL_TOKEN;
      if (!connection || !token) {
        throw new Error(
          "Writing domain routes needs EDGE_CONFIG and VERCEL_TOKEN.",
        );
      }
      const url = new URL(
        `https://api.vercel.com/v1/edge-config/${connection.id}/items`,
      );
      if (env.VERCEL_TEAM_ID)
        url.searchParams.set("teamId", env.VERCEL_TEAM_ID);
      const response = await fetcher(url, {
        method: "PATCH",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          items: [
            slug === null
              ? { operation: "delete", key }
              : { operation: "upsert", key, value: slug },
          ],
        }),
      });
      if (!response.ok && !(slug === null && response.status === 404)) {
        throw new Error(`Edge Config rejected the route: ${response.status}`);
      }
    },
  };
}

export function canRouteDomains(env: Env = serverEnv) {
  if (env.EDGE_CONFIG) return true;
  return (
    env.NODE_ENV !== "production" &&
    env.VERCEL_ENV !== "production" &&
    env.VERCEL_ENV !== "preview"
  );
}

function createRouteStore(env: Env = serverEnv) {
  return env.EDGE_CONFIG
    ? createEdgeConfigRouteStore(env.EDGE_CONFIG, env)
    : createLocalRouteStore();
}

const hitTtlMs = 60_000;
const missTtlMs = 15_000;
const maxCachedRoutes = 1_000;

// `use cache` has no effect in the proxy, so each instance keeps lookups in
// memory for a short time. A removed domain can serve for up to a minute.
export function createDomainRouteLookup(
  store: Pick<DomainRouteStore, "read">,
  options: { now?: () => number; env?: Env } = {},
) {
  const now = options.now ?? Date.now;
  const cache = new Map<string, { slug: string | null; expiresAt: number }>();
  return async function lookup(hostname: string) {
    const cached = cache.get(hostname);
    if (cached && cached.expiresAt > now()) return cached.slug;

    let slug: string | null;
    try {
      slug =
        (await store.read(getDomainRouteKey(hostname, options.env))) ?? null;
    } catch (error) {
      console.error("Could not read the domain route", error);
      return cached?.slug ?? null;
    }
    if (cache.size >= maxCachedRoutes) cache.clear();
    cache.set(hostname, {
      slug,
      expiresAt: now() + (slug ? hitTtlMs : missTtlMs),
    });
    return slug;
  };
}

let lookupDomainRoute: ((hostname: string) => Promise<string | null>) | null =
  null;

export function getStoreSlugForDomain(hostname: string) {
  lookupDomainRoute ??= createDomainRouteLookup(createRouteStore());
  return lookupDomainRoute(hostname);
}

export async function setDomainRoute(hostname: string, slug: string | null) {
  await createRouteStore().write(getDomainRouteKey(hostname), slug);
}

// Edge Config keeps routes across deploys; the local map loses them on a
// restart, so the dashboard puts them back whenever it checks a domain.
export async function ensureDomainRoute(hostname: string, slug: string) {
  if (serverEnv.EDGE_CONFIG) return;
  await setDomainRoute(hostname, slug);
}
