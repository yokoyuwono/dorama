/**
 * Server helpers for the affiliate routes (not a route itself).
 */
import "server-only";
import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { affiliateBalances, isSelfReferral } from "@/lib/affiliate";
import { PRICING, commissionRate, getPackage, isPromoCodeFromConfig } from "@/lib/pricing";
import { maskContact } from "@/lib/format";
import type { Affiliate, User, Withdrawal } from "@/lib/db/schema";
import {
  nextFriday,
  sanitizeAffiliateCode,
  type AffiliateDashboardResponse,
  type CommissionRow,
  type CommissionStatus,
  type WithdrawalRow,
  type WithdrawalStatus,
} from "@/components/affiliate/types";

const DAY = 86_400_000;

export function tierLabel(tier: string) {
  const t = (PRICING.affiliate.tiers as Record<string, { label: string; rate: number }>)[tier] ?? PRICING.affiliate.tiers.general;
  return `${t.label} ${Math.round(t.rate * 100)}%`;
}

/** Display name + sub-label matching the Pricing page naming. */
export function packageDisplay(code: string | null) {
  const pkg = code ? getPackage(code) : null;
  if (!pkg) return { name: code ?? "Paket", detail: "" };
  if (pkg.billingType === "retail") {
    const r = PRICING.retailPackages.find((p) => p.code === pkg.code);
    return { name: pkg.name, detail: `Eceran QRIS · ${r?.tier ?? ""} · ${pkg.credits} Kredit` };
  }
  return { name: `Langganan ${pkg.name}`, detail: `Tahunan · ${pkg.credits} Kredit/bln` };
}

export function toWithdrawalRow(w: Withdrawal): WithdrawalRow {
  return {
    id: w.id,
    amount: w.amount,
    method: w.method,
    account: w.account,
    accountName: w.accountName,
    status: w.status as WithdrawalStatus,
    createdAt: w.createdAt.toISOString(),
    paidAt: w.paidAt ? w.paidAt.toISOString() : null,
  };
}

export function isCodeTaken(code: string) {
  if (isPromoCodeFromConfig(code)) return true;
  return !!getDb().select({ id: schema.affiliates.id }).from(schema.affiliates).where(eq(schema.affiliates.code, code)).get();
}

/** Suggest an unused code from the user's name / email / WhatsApp. */
export function suggestCode(user: User) {
  const fromName = sanitizeAffiliateCode((user.name ?? "").split(/\s+/)[0] ?? "");
  const fromEmail = sanitizeAffiliateCode((user.email ?? "").split("@")[0] ?? "");
  let base = (fromName.length >= 3 ? fromName : fromEmail.length >= 3 ? fromEmail : "KILAT").slice(0, 12);
  if (base.length < 3) base = "KILAT";
  if (!isCodeTaken(base)) return base;
  for (let i = 0; i < 50; i++) {
    const candidate = `${base}${Math.floor(10 + Math.random() * 990)}`.slice(0, 16);
    if (!isCodeTaken(candidate)) return candidate;
  }
  return `${base.slice(0, 8)}${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

export function pendingWithdrawalFor(affiliateId: string) {
  return (
    getDb()
      .select()
      .from(schema.withdrawals)
      .where(and(eq(schema.withdrawals.affiliateId, affiliateId), eq(schema.withdrawals.status, "requested")))
      .get() ?? null
  );
}

export function buildDashboard(user: User, aff: Affiliate | null): AffiliateDashboardResponse {
  if (!aff) {
    return {
      affiliate: null,
      rules: PRICING.affiliate,
      suggestedCode: suggestCode(user),
      defaultPayoutName: user.name ?? "",
    };
  }
  const db = getDb();
  const balances = affiliateBalances(aff.id); // also releases matured commissions

  const clickCount = (since?: Date) =>
    Number(
      db
        .select({ n: sql<number>`count(*)` })
        .from(schema.referralClicks)
        .where(
          since
            ? and(eq(schema.referralClicks.affiliateId, aff.id), gt(schema.referralClicks.createdAt, since))
            : eq(schema.referralClicks.affiliateId, aff.id),
        )
        .get()?.n ?? 0,
    );

  const rows = db
    .select({
      c: schema.commissions,
      buyerEmail: schema.users.email,
      buyerWa: schema.users.whatsapp,
    })
    .from(schema.commissions)
    .leftJoin(schema.users, eq(schema.users.id, schema.commissions.buyerUserId))
    .where(eq(schema.commissions.affiliateId, aff.id))
    .orderBy(desc(schema.commissions.createdAt))
    .limit(200)
    .all();

  const commissions: CommissionRow[] = rows.map(({ c, buyerEmail, buyerWa }) => {
    const pkg = packageDisplay(c.packageCode);
    const contact = buyerEmail || buyerWa;
    return {
      id: c.id,
      createdAt: c.createdAt.toISOString(),
      buyer: contact ? maskContact(contact) : "Pembeli",
      packageCode: c.packageCode,
      packageName: pkg.name,
      packageDetail: pkg.detail,
      netAmount: c.netAmount,
      ratePct: c.rate / 100,
      commissionAmount: c.commissionAmount,
      status: c.status as CommissionStatus,
      availableAt: c.availableAt.toISOString(),
    };
  });

  const withdrawals = db
    .select()
    .from(schema.withdrawals)
    .where(eq(schema.withdrawals.affiliateId, aff.id))
    .orderBy(desc(schema.withdrawals.createdAt))
    .limit(50)
    .all()
    .map(toWithdrawalRow);
  const pending = withdrawals.find((w) => w.status === "requested") ?? null;

  return {
    affiliate: {
      id: aff.id,
      code: aff.code,
      tier: aff.tier,
      payoutBank: aff.payoutBank,
      payoutAccount: aff.payoutAccount,
      payoutName: aff.payoutName,
      createdAt: aff.createdAt.toISOString(),
    },
    tierLabel: tierLabel(aff.tier),
    rate: commissionRate(aff.tier),
    balances,
    clicks: { total: clickCount(), last7d: clickCount(new Date(Date.now() - 7 * DAY)) },
    commissions,
    withdrawals,
    canWithdraw: !pending && balances.available >= PRICING.affiliate.minWithdrawIdr,
    pendingWithdrawal: pending,
    nextPayoutDate: nextFriday().toISOString(),
    rules: PRICING.affiliate,
  };
}

export type WithdrawResult =
  | { ok: true; withdrawal: Withdrawal; commissionIds: string[] }
  | { ok: false; status: number; error: string; message: string; extra?: Record<string, unknown> };

/**
 * Request a payout of the whole 'available' balance, atomically:
 * release matured → refuse if a request is pending (409) or sum < min (400) →
 * insert withdrawals(requested) → mark those commissions 'requested' with withdrawalId.
 */
export function requestWithdrawal(
  affiliateId: string,
  payout: { method?: string; account?: string; accountName?: string } = {},
): WithdrawResult {
  const db = getDb();
  const min = PRICING.affiliate.minWithdrawIdr;
  return db.transaction((tx) => {
    const aff = tx.select().from(schema.affiliates).where(eq(schema.affiliates.id, affiliateId)).get();
    if (!aff) return { ok: false, status: 404, error: "not_affiliate", message: "Akun affiliate tidak ditemukan." };

    // Same SQLite connection → runs inside this transaction.
    tx.update(schema.commissions)
      .set({ status: "available" })
      .where(
        and(
          eq(schema.commissions.affiliateId, affiliateId),
          eq(schema.commissions.status, "holding"),
          sql`${schema.commissions.availableAt} <= ${Date.now()}`,
        ),
      )
      .run();

    const pending = tx
      .select()
      .from(schema.withdrawals)
      .where(and(eq(schema.withdrawals.affiliateId, affiliateId), eq(schema.withdrawals.status, "requested")))
      .get();
    if (pending)
      return {
        ok: false,
        status: 409,
        error: "withdrawal_pending",
        message: "Masih ada penarikan yang sedang diproses. Tunggu sampai dicairkan hari Jumat.",
        extra: { withdrawal: toWithdrawalRow(pending) },
      };

    const avail = tx
      .select({ id: schema.commissions.id, amount: schema.commissions.commissionAmount })
      .from(schema.commissions)
      .where(and(eq(schema.commissions.affiliateId, affiliateId), eq(schema.commissions.status, "available")))
      .all();
    const total = avail.reduce((s, r) => s + r.amount, 0);
    if (total < min)
      return {
        ok: false,
        status: 400,
        error: "below_minimum",
        message: `Saldo siap cair minimal ${"Rp " + min.toLocaleString("id-ID")} untuk bisa ditarik.`,
        extra: { available: total, min },
      };

    const method = payout.method || aff.payoutBank;
    const account = payout.account || aff.payoutAccount;
    const accountName = payout.accountName || aff.payoutName;
    if (!method || !account || !accountName)
      return { ok: false, status: 400, error: "payout_required", message: "Lengkapi metode, nomor rekening & nama pemilik." };

    if (payout.method || payout.account || payout.accountName) {
      tx.update(schema.affiliates)
        .set({ payoutBank: method, payoutAccount: account, payoutName: accountName })
        .where(eq(schema.affiliates.id, affiliateId))
        .run();
    }

    const withdrawal = tx
      .insert(schema.withdrawals)
      .values({ affiliateId, amount: total, method, account, accountName, status: "requested" })
      .returning()
      .get();
    const ids = avail.map((r) => r.id);
    tx.update(schema.commissions)
      .set({ status: "requested", withdrawalId: withdrawal.id })
      .where(and(eq(schema.commissions.affiliateId, affiliateId), eq(schema.commissions.status, "available"), inArray(schema.commissions.id, ids)))
      .run();
    return { ok: true, withdrawal, commissionIds: ids };
  });
}

/**
 * Record a referral click: skip the owner's own clicks and dedupe per ipHash per affiliate per 24 h.
 * Returns whether the visitor is the owner (no cookie then) and whether a row was inserted.
 */
export function recordReferralClick(
  aff: Affiliate,
  visitor: { userId?: string | null; ipHash: string },
  landingPath: string,
): { self: boolean; counted: boolean } {
  if (isSelfReferral(aff, { userId: visitor.userId ?? null, ipHash: visitor.ipHash })) return { self: true, counted: false };
  const db = getDb();
  const recent = db
    .select({ id: schema.referralClicks.id })
    .from(schema.referralClicks)
    .where(
      and(
        eq(schema.referralClicks.affiliateId, aff.id),
        eq(schema.referralClicks.ipHash, visitor.ipHash),
        gt(schema.referralClicks.createdAt, new Date(Date.now() - DAY)),
      ),
    )
    .get();
  if (recent) return { self: false, counted: false };
  db.insert(schema.referralClicks).values({ affiliateId: aff.id, ipHash: visitor.ipHash, landingPath }).run();
  return { self: false, counted: true };
}
