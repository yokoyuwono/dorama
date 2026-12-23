/**
 * Shared affiliate types & constants (client + server safe — no server imports here).
 * Response shape of GET /api/affiliate and friends.
 */
import type { PRICING } from "@/lib/pricing";

export type AffiliateRules = typeof PRICING.affiliate;

export const PAYOUT_METHODS = [
  { code: "BCA", label: "BCA", kind: "bank" },
  { code: "BRI", label: "BRI", kind: "bank" },
  { code: "BNI", label: "BNI", kind: "bank" },
  { code: "Mandiri", label: "Mandiri", kind: "bank" },
  { code: "DANA", label: "DANA", kind: "ewallet" },
  { code: "OVO", label: "OVO", kind: "ewallet" },
  { code: "GoPay", label: "GoPay", kind: "ewallet" },
  { code: "ShopeePay", label: "ShopeePay", kind: "ewallet" },
] as const;

export type PayoutMethod = (typeof PAYOUT_METHODS)[number]["code"];
export const PAYOUT_METHOD_CODES = PAYOUT_METHODS.map((m) => m.code) as [PayoutMethod, ...PayoutMethod[]];

export function payoutKind(method: string | null | undefined) {
  return PAYOUT_METHODS.find((m) => m.code === method)?.kind ?? "bank";
}

/** Affiliate code rule: uppercase A–Z / 0–9, 3–16 chars. */
export const AFFILIATE_CODE_RE = /^[A-Z0-9]{3,16}$/;

export function sanitizeAffiliateCode(raw: string) {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
}

/** Bank account / e-wallet number: digits only, 6–20. */
export function sanitizeAccountNumber(raw: string) {
  return raw.replace(/[^\d]/g, "").slice(0, 20);
}
export const ACCOUNT_RE = /^\d{6,20}$/;

export function maskAccount(acc: string | null | undefined) {
  if (!acc) return "-";
  return acc.length > 4 ? `•••• ${acc.slice(-4)}` : acc;
}

export type CommissionStatus = "holding" | "available" | "requested" | "paid";
export type WithdrawalStatus = "requested" | "paid" | "rejected";

export type AffiliateInfo = {
  id: string;
  code: string;
  tier: string;
  payoutBank: string | null;
  payoutAccount: string | null;
  payoutName: string | null;
  createdAt: string;
};

export type CommissionRow = {
  id: string;
  createdAt: string;
  buyer: string;
  packageCode: string | null;
  packageName: string;
  packageDetail: string;
  netAmount: number;
  ratePct: number;
  commissionAmount: number;
  status: CommissionStatus;
  availableAt: string;
};

export type WithdrawalRow = {
  id: string;
  amount: number;
  method: string;
  account: string;
  accountName: string;
  status: WithdrawalStatus;
  createdAt: string;
  paidAt: string | null;
};

export type AffiliateBalances = { holding: number; available: number; requested: number; paid: number };

export type AffiliateDashboardResponse =
  | {
      affiliate: null;
      rules: AffiliateRules;
      suggestedCode: string;
      defaultPayoutName: string;
    }
  | {
      affiliate: AffiliateInfo;
      tierLabel: string;
      rate: number;
      balances: AffiliateBalances;
      clicks: { total: number; last7d: number };
      commissions: CommissionRow[];
      withdrawals: WithdrawalRow[];
      canWithdraw: boolean;
      pendingWithdrawal: WithdrawalRow | null;
      nextPayoutDate: string;
      rules: AffiliateRules;
    };

/** Next payout day (Friday). If today is Friday, today. */
export function nextFriday(from = new Date()) {
  const d = new Date(from);
  d.setHours(0, 0, 0, 0);
  const diff = (5 - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + diff);
  return d;
}
