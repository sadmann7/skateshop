import {
  and,
  count,
  eq,
  gt,
  isNotNull,
  isNull,
  lt,
  lte,
  or,
  sql,
} from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  storeDomains,
  storeDomainVerifications,
  stores,
} from "./schema/index.ts";

export const maxDomainAddsPerHour = 5;

/** Selects the hostname of a store's verified domain, or null, in a query over `stores`. */
export const storeVerifiedDomain = sql<
  string | null
>`(select domain.hostname from ${storeDomains} as domain where domain.store_id = ${stores}.id and domain.removed_at is null and domain.verified_at is not null)`;

const domainColumns = {
  id: storeDomains.id,
  hostname: storeDomains.hostname,
  verifiedAt: storeDomains.verifiedAt,
  createdAt: storeDomains.createdAt,
};

export type ActiveStoreDomain = Awaited<ReturnType<typeof getStoreDomain>>;

/** Loads the domain a store serves on, if it has one. */
export async function getStoreDomain(db: Database, storeId: string) {
  const [domain] = await db
    .select(domainColumns)
    .from(storeDomains)
    .where(
      and(eq(storeDomains.storeId, storeId), isNull(storeDomains.removedAt)),
    );
  return domain ?? null;
}

export type ClaimStoreDomainResult =
  | { domain: NonNullable<ActiveStoreDomain>; error?: never }
  | {
      domain?: never;
      error: "has-domain" | "taken" | "rate-limited" | "not-found";
    };

/** Claims a hostname for a store, unless the store has one, another store holds it, or the store added too many this hour. */
export async function claimStoreDomain(
  db: Database,
  storeId: string,
  hostname: string,
  now = new Date(),
): Promise<ClaimStoreDomainResult> {
  try {
    return await db.transaction(async (tx) => {
      // Locking the store row serializes concurrent adds, so the hourly cap holds.
      const [store] = await tx
        .select({ id: stores.id })
        .from(stores)
        .where(and(eq(stores.id, storeId), isNull(stores.archivedAt)))
        .for("update");
      if (!store) return { error: "not-found" as const };

      const [active] = await tx
        .select({ id: storeDomains.id })
        .from(storeDomains)
        .where(
          and(
            eq(storeDomains.storeId, storeId),
            isNull(storeDomains.removedAt),
          ),
        );
      if (active) return { error: "has-domain" as const };

      const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
      const [recent] = await tx
        .select({ count: count() })
        .from(storeDomains)
        .where(
          and(
            eq(storeDomains.storeId, storeId),
            gt(storeDomains.createdAt, hourAgo),
            lte(storeDomains.createdAt, now),
          ),
        );
      if ((recent?.count ?? 0) >= maxDomainAddsPerHour) {
        return { error: "rate-limited" as const };
      }

      const [taken] = await tx
        .select({ id: storeDomains.id })
        .from(storeDomains)
        .where(
          and(
            eq(storeDomains.hostname, hostname),
            isNull(storeDomains.removedAt),
          ),
        );
      if (taken) return { error: "taken" as const };

      const [domain] = await tx
        .insert(storeDomains)
        .values({ storeId, hostname, createdAt: now, updatedAt: now })
        .returning(domainColumns);
      if (!domain) throw new Error("Insert returned no row");
      return { domain };
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { error: "taken" };
    throw error;
  }
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === "23505") return true;
  return "cause" in error && isUniqueViolation(error.cause);
}

/** Frees a store's domain so the store or another can add it again. */
export async function releaseStoreDomain(
  db: Database,
  storeId: string,
  domainId: string,
) {
  const [released] = await db
    .update(storeDomains)
    .set({ removedAt: new Date() })
    .where(
      and(
        eq(storeDomains.id, domainId),
        eq(storeDomains.storeId, storeId),
        isNull(storeDomains.removedAt),
      ),
    )
    .returning({ hostname: storeDomains.hostname });
  return released ?? null;
}

/** Records whether a store's domain serves the store, and reports whether that changed. */
export async function setStoreDomainVerified(
  db: Database,
  storeId: string,
  domainId: string,
  isVerified: boolean,
) {
  const changed = await db
    .update(storeDomains)
    .set({ verifiedAt: isVerified ? new Date() : null })
    .where(
      and(
        eq(storeDomains.id, domainId),
        eq(storeDomains.storeId, storeId),
        isNull(storeDomains.removedAt),
        isVerified
          ? isNull(storeDomains.verifiedAt)
          : isNotNull(storeDomains.verifiedAt),
      ),
    )
    .returning({ id: storeDomains.id });
  return changed.length > 0;
}

export const maxVerifyAttemptsPerHour = 40;

/** Takes the domain's turn to ask the host to verify it, at most once per interval and within a budget shared by every store. */
export async function claimVerifyAttempt(
  db: Database,
  storeId: string,
  domainId: string,
  minIntervalMs: number,
  now = new Date(),
) {
  const cutoff = new Date(now.getTime() - minIntervalMs);
  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  return db.transaction(async (tx) => {
    // The host's verification limit is per team, so every attempt counts
    // against one budget, claimed one at a time.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext('skateshop.store_domain_verifications'))`,
    );
    const [recent] = await tx
      .select({ count: count() })
      .from(storeDomainVerifications)
      .where(
        and(
          gt(storeDomainVerifications.createdAt, hourAgo),
          lte(storeDomainVerifications.createdAt, now),
        ),
      );
    if ((recent?.count ?? 0) >= maxVerifyAttemptsPerHour) return false;

    const claimed = await tx
      .update(storeDomains)
      .set({ verifyRequestedAt: now })
      .where(
        and(
          eq(storeDomains.id, domainId),
          eq(storeDomains.storeId, storeId),
          isNull(storeDomains.removedAt),
          or(
            isNull(storeDomains.verifyRequestedAt),
            lt(storeDomains.verifyRequestedAt, cutoff),
          ),
        ),
      )
      .returning({ id: storeDomains.id });
    if (claimed.length === 0) return false;

    await tx
      .insert(storeDomainVerifications)
      .values({ storeId, domainId, createdAt: now });
    return true;
  });
}
