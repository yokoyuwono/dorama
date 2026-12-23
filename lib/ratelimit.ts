/**
 * Fixed-window rate limiter. Driver "db" uses the SQLite rate_limits table;
 * driver "redis" (production, PRD §2B.2) uses INCR + EXPIRE on REDIS_URL.
 */
import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { env } from "@/lib/env";

export type RateLimitResult = { allowed: boolean; remaining: number; resetAt: Date };

export async function rateLimit(key: string, max: number, windowMs: number): Promise<RateLimitResult> {
  if (env.RATE_LIMIT_DRIVER === "redis") return redisLimit(key, max, windowMs);
  const db = getDb();
  const now = Date.now();
  return db.transaction((tx) => {
    const row = tx.select().from(schema.rateLimits).where(eq(schema.rateLimits.key, key)).get();
    if (!row || row.resetAt.getTime() <= now) {
      const resetAt = new Date(now + windowMs);
      tx.insert(schema.rateLimits)
        .values({ key, count: 1, resetAt })
        .onConflictDoUpdate({ target: schema.rateLimits.key, set: { count: 1, resetAt } })
        .run();
      return { allowed: true, remaining: max - 1, resetAt };
    }
    if (row.count >= max) return { allowed: false, remaining: 0, resetAt: row.resetAt };
    tx.update(schema.rateLimits).set({ count: row.count + 1 }).where(eq(schema.rateLimits.key, key)).run();
    return { allowed: true, remaining: max - row.count - 1, resetAt: row.resetAt };
  });
}

/** Peek without consuming. */
export function peekRateLimit(key: string, max: number): RateLimitResult {
  const row = getDb().select().from(schema.rateLimits).where(eq(schema.rateLimits.key, key)).get();
  if (!row || row.resetAt.getTime() <= Date.now()) return { allowed: true, remaining: max, resetAt: new Date() };
  return { allowed: row.count < max, remaining: Math.max(0, max - row.count), resetAt: row.resetAt };
}

export function resetRateLimit(key: string) {
  getDb().delete(schema.rateLimits).where(eq(schema.rateLimits.key, key)).run();
}

async function redisLimit(key: string, max: number, windowMs: number): Promise<RateLimitResult> {
  const { default: IORedis } = await import("ioredis");
  const g = globalThis as unknown as { __kilatRedis?: InstanceType<typeof IORedis> };
  g.__kilatRedis ??= new IORedis(env.REDIS_URL, { maxRetriesPerRequest: 2 });
  const r = g.__kilatRedis;
  const k = `rl:${key}`;
  const count = await r.incr(k);
  if (count === 1) await r.pexpire(k, windowMs);
  const ttl = await r.pttl(k);
  return { allowed: count <= max, remaining: Math.max(0, max - count), resetAt: new Date(Date.now() + Math.max(0, ttl)) };
}
