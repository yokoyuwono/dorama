/**
 * Affiliate attribution & commission rules (PRD §4C):
 *  - ?ref=CODE cookie lives 30 days (REF_COOKIE)
 *  - first settled purchase locks users.referred_by_code for 90 days (repeat orders still count)
 *  - commission = net_amount × tier rate, 'holding' for 5 days, then 'available'
 *  - self-referral (same user / contact / IP as the affiliate owner) is blocked
 */
import "server-only";
import { and, eq, lte, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { PRICING, commissionFor, commissionRate } from "@/lib/pricing";
import { env } from "@/lib/env";
import type { Transaction, User } from "@/lib/db/schema";

export const REF_COOKIE = "ref_code";
const DAY = 86_400_000;

export function normalizeCode(code: string) {
  return code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
}

export function findAffiliateByCode(code: string) {
  const c = normalizeCode(code);
  if (!c) return null;
  return getDb().select().from(schema.affiliates).where(eq(schema.affiliates.code, c)).get() ?? null;
}

export function getAffiliateForUser(userId: string) {
  return getDb().select().from(schema.affiliates).where(eq(schema.affiliates.userId, userId)).get() ?? null;
}

/**
 * True when the buyer is (or looks like) the owner of the affiliate code:
 * same user id, same email / WhatsApp, or same IP hash.
 */
export function isSelfReferral(
  affiliate: { userId: string },
  buyer: { userId?: string | null; contact?: string | null; ipHash?: string | null },
) {
  if (buyer.userId && buyer.userId === affiliate.userId) return true;
  const owner = getDb().select().from(schema.users).where(eq(schema.users.id, affiliate.userId)).get();
  if (!owner) return false;
  if (buyer.contact && (buyer.contact === owner.email || buyer.contact === owner.whatsapp)) return true;
  // IP matching is skipped in mock mode: on localhost every account shares one IP.
  if (!env.MOCK_MODE && buyer.ipHash && owner.signupIpHash && buyer.ipHash === owner.signupIpHash) return true;
  return false;
}

/** The affiliate code that should earn commission for this buyer right now. */
export function resolveAttribution(buyer: User, cookieOrPromoCode: string | null): string | null {
  if (buyer.referredByCode && buyer.referralLockedUntil && buyer.referralLockedUntil.getTime() > Date.now()) {
    return buyer.referredByCode; // locked attribution wins for 90 days
  }
  return cookieOrPromoCode ? normalizeCode(cookieOrPromoCode) : null;
}

/** Called inside the settlement DB transaction. Idempotent thanks to commissions.transaction_id UNIQUE. */
export function recordCommission(tx: Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0], trx: Transaction) {
  if (!trx.affiliateCode) return null;
  const aff = tx.select().from(schema.affiliates).where(eq(schema.affiliates.code, trx.affiliateCode)).get();
  if (!aff || aff.userId === trx.userId) return null;

  const buyer = tx.select().from(schema.users).where(eq(schema.users.id, trx.userId)).get();
  if (buyer) {
    const lockActive = buyer.referralLockedUntil && buyer.referralLockedUntil.getTime() > Date.now();
    if (!lockActive) {
      tx.update(schema.users)
        .set({ referredByCode: aff.code, referralLockedUntil: new Date(Date.now() + PRICING.affiliate.lockDays * DAY) })
        .where(eq(schema.users.id, buyer.id))
        .run();
    } else if (buyer.referredByCode !== aff.code) {
      return null; // locked to a different affiliate
    }
  }

  const amount = commissionFor(trx.netAmount, aff.tier, trx.packageCode);
  if (amount <= 0) return null;
  return tx
    .insert(schema.commissions)
    .values({
      affiliateId: aff.id,
      transactionId: trx.id,
      buyerUserId: trx.userId,
      packageCode: trx.packageCode,
      netAmount: trx.netAmount,
      rate: Math.round(commissionRate(aff.tier, trx.packageCode) * 10000),
      commissionAmount: amount,
      status: "holding",
      availableAt: new Date(Date.now() + PRICING.affiliate.holdingDays * DAY),
    })
    .onConflictDoNothing()
    .returning()
    .get();
}

/** Move matured 'holding' commissions to 'available'. Cheap; call before reading balances. */
export function releaseMaturedCommissions(affiliateId?: string) {
  const db = getDb();
  const cond = and(eq(schema.commissions.status, "holding"), lte(schema.commissions.availableAt, new Date()));
  db.update(schema.commissions)
    .set({ status: "available" })
    .where(affiliateId ? and(cond, eq(schema.commissions.affiliateId, affiliateId)) : cond)
    .run();
}

export function affiliateBalances(affiliateId: string) {
  releaseMaturedCommissions(affiliateId);
  const rows = getDb()
    .select({ status: schema.commissions.status, total: sql<number>`coalesce(sum(${schema.commissions.commissionAmount}),0)` })
    .from(schema.commissions)
    .where(eq(schema.commissions.affiliateId, affiliateId))
    .groupBy(schema.commissions.status)
    .all();
  const by = Object.fromEntries(rows.map((r) => [r.status, Number(r.total)]));
  return {
    holding: by.holding ?? 0,
    available: by.available ?? 0,
    requested: by.requested ?? 0,
    paid: by.paid ?? 0,
  };
}

/** Admin payout: mark a requested withdrawal (and its commissions) as paid. */
export function markWithdrawalPaid(withdrawalId: string) {
  const db = getDb();
  return db.transaction((tx) => {
    const w = tx
      .update(schema.withdrawals)
      .set({ status: "paid", paidAt: new Date() })
      .where(and(eq(schema.withdrawals.id, withdrawalId), eq(schema.withdrawals.status, "requested")))
      .returning()
      .get();
    if (!w) return null;
    tx.update(schema.commissions).set({ status: "paid" }).where(eq(schema.commissions.withdrawalId, w.id)).run();
    return w;
  });
}
