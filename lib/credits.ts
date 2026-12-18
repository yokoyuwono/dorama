/**
 * Credit balance operations. Every change writes credit_ledger (audit trail).
 * Deduction is a single atomic `UPDATE ... WHERE credits >= cost` so a double-click
 * or two parallel requests can never push the balance below zero.
 */
import "server-only";
import { and, eq, gte, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

export type LedgerReason =
  | "topup_qris"
  | "subscription_monthly"
  | "subscription_expire"
  | "render_video"
  | "render_image"
  | "system_refund"
  | "admin_grant"
  | "admin_deduct";

/** Atomically deduct `cost`. Returns the new balance, or null if the balance was insufficient. */
export function deductCredits(userId: string, cost: number, reason: LedgerReason, referenceId: string): number | null {
  const db = getDb();
  return db.transaction((tx) => {
    const row = tx
      .update(schema.users)
      .set({ credits: sql`${schema.users.credits} - ${cost}` })
      .where(and(eq(schema.users.id, userId), gte(schema.users.credits, cost)))
      .returning({ credits: schema.users.credits })
      .get();
    if (!row) return null;
    tx.insert(schema.creditLedger)
      .values({ userId, amount: -cost, reason, referenceId, balanceAfter: row.credits })
      .run();
    return row.credits;
  });
}

/** Add credits (top-up, subscription, admin grant). Returns the new balance. */
export function grantCredits(userId: string, amount: number, reason: LedgerReason, referenceId: string): number {
  const db = getDb();
  return db.transaction((tx) => {
    const row = tx
      .update(schema.users)
      .set({ credits: sql`${schema.users.credits} + ${amount}` })
      .where(eq(schema.users.id, userId))
      .returning({ credits: schema.users.credits })
      .get();
    if (!row) throw new Error(`grantCredits: user ${userId} not found`);
    tx.insert(schema.creditLedger)
      .values({ userId, amount, reason, referenceId, balanceAfter: row.credits })
      .run();
    return row.credits;
  });
}

/**
 * Refund a failed render exactly once (guarded by render_jobs.refunded_at).
 * Returns the refunded amount (0 if nothing to refund / already refunded).
 */
export function refundJob(jobId: string): number {
  const db = getDb();
  return db.transaction((tx) => {
    const job = tx
      .update(schema.renderJobs)
      .set({ refundedAt: new Date() })
      .where(and(eq(schema.renderJobs.id, jobId), isNull(schema.renderJobs.refundedAt)))
      .returning()
      .get();
    if (!job || !job.userId || job.creditsCharged <= 0) return 0;
    const row = tx
      .update(schema.users)
      .set({ credits: sql`${schema.users.credits} + ${job.creditsCharged}` })
      .where(eq(schema.users.id, job.userId))
      .returning({ credits: schema.users.credits })
      .get();
    tx.insert(schema.creditLedger)
      .values({
        userId: job.userId,
        amount: job.creditsCharged,
        reason: "system_refund",
        referenceId: jobId,
        balanceAfter: row?.credits ?? null,
      })
      .run();
    return job.creditsCharged;
  });
}
