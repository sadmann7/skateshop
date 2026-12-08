import { and, eq, gt, lt, sql } from "drizzle-orm";

import type { Database } from "./index.ts";

import { rateLimits } from "./schema/index.ts";

export interface RateLimit {
  limit: number;
  windowSeconds: number;
}

/** Counts one attempt against a key and tells whether it fits in the limit, with the seconds until the window resets. */
export async function consumeRateLimit(
  db: Database,
  key: string,
  { limit, windowSeconds }: RateLimit,
) {
  const window = sql`make_interval(secs => ${windowSeconds})`;
  const isExpired = sql`${rateLimits.resetAt} <= now()`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: 1, resetAt: sql`now() + ${window}` })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${isExpired} then 1 else ${rateLimits.count} + 1 end`,
        resetAt: sql`case when ${isExpired} then now() + ${window} else ${rateLimits.resetAt} end`,
      },
    })
    .returning({
      count: rateLimits.count,
      retryAfterSeconds: sql<number>`ceil(extract(epoch from ${rateLimits.resetAt} - now()))::int`,
    });
  if (!row) throw new Error("Could not count a rate-limited attempt.");

  if (row.count === 1) {
    await db
      .delete(rateLimits)
      .where(lt(rateLimits.resetAt, sql`now() - interval '1 day'`));
  }
  return {
    isAllowed: row.count <= limit,
    retryAfterSeconds: Math.max(0, row.retryAfterSeconds),
  };
}

/** Gives back one attempt counted against a key, for an attempt that turned out not to do the limited thing. */
export async function refundRateLimit(db: Database, key: string) {
  await db
    .update(rateLimits)
    .set({ count: sql`${rateLimits.count} - 1` })
    .where(
      and(
        eq(rateLimits.key, key),
        gt(rateLimits.count, 0),
        gt(rateLimits.resetAt, sql`now()`),
      ),
    );
}
