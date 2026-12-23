/**
 * Settlement handling shared by the Midtrans webhook (and its mock simulator).
 * Idempotent: the status flip `pending → settlement` is a conditional UPDATE, so a
 * notification delivered twice grants credits & commission only once.
 */
import "server-only";
import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { recordCommission } from "@/lib/affiliate";
import { PRICING } from "@/lib/pricing";
import type { MidtransNotification } from "@/lib/midtrans";

const DAY = 86_400_000;

export type SettlementResult =
  | { ok: true; outcome: "settled" | "already_processed" | "status_updated" | "ignored"; orderId: string }
  | { ok: false; reason: "not_found" | "amount_mismatch" };

function mapStatus(n: MidtransNotification): "settlement" | "pending" | "expire" | "failed" {
  const s = n.transaction_status;
  if (s === "settlement" || (s === "capture" && (n.fraud_status ?? "accept") === "accept")) return "settlement";
  if (s === "pending") return "pending";
  if (s === "expire") return "expire";
  return "failed"; // deny | cancel | failure | refund ...
}

export function handleMidtransNotification(n: MidtransNotification): SettlementResult {
  const db = getDb();
  const trx = db.select().from(schema.transactions).where(eq(schema.transactions.orderId, n.order_id)).get();
  if (!trx) return { ok: false, reason: "not_found" };
  if (Math.round(Number(n.gross_amount)) !== trx.netAmount) return { ok: false, reason: "amount_mismatch" };

  const next = mapStatus(n);
  if (next === "pending") return { ok: true, outcome: "ignored", orderId: trx.orderId };

  if (next !== "settlement") {
    db.update(schema.transactions)
      .set({ status: next, midtransPayload: n })
      .where(and(eq(schema.transactions.id, trx.id), eq(schema.transactions.status, "pending")))
      .run();
    return { ok: true, outcome: "status_updated", orderId: trx.orderId };
  }

  const settled = db.transaction((tx) => {
    const flipped = tx
      .update(schema.transactions)
      .set({ status: "settlement", settledAt: new Date(), midtransPayload: n })
      .where(and(eq(schema.transactions.id, trx.id), eq(schema.transactions.status, "pending")))
      .returning()
      .get();
    if (!flipped) return false; // already processed

    // 1) credits + ledger
    const user = tx.select().from(schema.users).where(eq(schema.users.id, flipped.userId)).get()!;
    const balance = user.credits + flipped.credits;
    tx.update(schema.users).set({ credits: balance }).where(eq(schema.users.id, user.id)).run();
    tx.insert(schema.creditLedger)
      .values({
        userId: user.id,
        amount: flipped.credits,
        reason: flipped.billingType === "annual" ? "subscription_monthly" : "topup_qris",
        referenceId: flipped.orderId,
        balanceAfter: balance,
      })
      .run();

    // 2) annual plan → subscription with monthly credit reset
    if (flipped.billingType === "annual") {
      const now = Date.now();
      tx.insert(schema.subscriptions)
        .values({
          userId: user.id,
          planCode: flipped.packageCode,
          monthlyCredits: flipped.credits,
          transactionId: flipped.id,
          currentPeriodEnd: new Date(now + PRICING.subscription.periodDays * DAY),
          expiresAt: new Date(now + 365 * DAY),
        })
        .run();
    }

    // 3) affiliate commission (holding 5 days) + 90-day attribution lock
    recordCommission(tx, flipped);
    return true;
  });

  return { ok: true, outcome: settled ? "settled" : "already_processed", orderId: trx.orderId };
}

/** Ledger reasons that count as spending (net of refunds) within a subscription period. */
const USAGE_REASONS = ["render_video", "render_image", "system_refund"];

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

/**
 * Subscription credits still unused at the end of a period. Usage is counted against the
 * subscription first (it expires, retail credits do not), so what is left of the monthly
 * grant is `monthlyCredits − net usage in the period`, capped by the user's balance.
 */
function unusedSubscriptionCredits(tx: Tx, userId: string, monthlyCredits: number, start: Date, end: Date, balance: number) {
  const row = tx
    .select({ total: sql<number>`coalesce(sum(${schema.creditLedger.amount}), 0)` })
    .from(schema.creditLedger)
    .where(
      and(
        eq(schema.creditLedger.userId, userId),
        inArray(schema.creditLedger.reason, USAGE_REASONS),
        gte(schema.creditLedger.createdAt, start),
        lt(schema.creditLedger.createdAt, end),
      ),
    )
    .get();
  const used = Math.max(0, -Number(row?.total ?? 0));
  return Math.max(0, Math.min(balance, monthlyCredits - used));
}

/**
 * Monthly reset for annual subscriptions whose period has ended: unused subscription
 * credits expire (no roll-over), then the next month's credits are granted. After the
 * last period the subscription is marked expired. Retail (QRIS) credits never expire.
 * Called lazily (e.g. from /api/me) and by the worker housekeeping tick.
 */
export function rollSubscriptionPeriods(userId?: string) {
  const db = getDb();
  const now = Date.now();
  const period = PRICING.subscription.periodDays * DAY;
  const subs = db.select().from(schema.subscriptions).where(eq(schema.subscriptions.status, "active")).all();
  for (const s of subs) {
    if (userId && s.userId !== userId) continue;
    let periodEnd = s.currentPeriodEnd.getTime();
    while (periodEnd <= now) {
      const end = periodEnd;
      const renew = end + period <= s.expiresAt.getTime();
      db.transaction((tx) => {
        const u = tx.select().from(schema.users).where(eq(schema.users.id, s.userId)).get();
        if (u) {
          const unused = unusedSubscriptionCredits(tx, u.id, s.monthlyCredits, new Date(end - period), new Date(end), u.credits);
          let balance = u.credits;
          if (unused > 0) {
            balance -= unused;
            tx.insert(schema.creditLedger)
              .values({ userId: u.id, amount: -unused, reason: "subscription_expire", referenceId: s.id, balanceAfter: balance, createdAt: new Date(end) })
              .run();
          }
          if (renew) {
            balance += s.monthlyCredits;
            tx.insert(schema.creditLedger)
              .values({ userId: u.id, amount: s.monthlyCredits, reason: "subscription_monthly", referenceId: s.id, balanceAfter: balance, createdAt: new Date(end) })
              .run();
          }
          tx.update(schema.users).set({ credits: balance }).where(eq(schema.users.id, u.id)).run();
        }
        tx.update(schema.subscriptions)
          .set(renew ? { currentPeriodEnd: new Date(end + period) } : { status: "expired" })
          .where(eq(schema.subscriptions.id, s.id))
          .run();
      });
      if (!renew) break;
      periodEnd = end + period;
    }
  }
}
