/**
 * Typed accessors over config/pricing.json. Importable from client & server.
 * Change prices/credits in the JSON file, never here.
 */
import pricing from "@/config/pricing.json";

export type ActionCode = keyof typeof pricing.actions;
export type JobType = "free_preview" | "image_pack" | "video_hemat" | "video_pro";

export type Action = {
  code: ActionCode;
  label: string;
  shortLabel?: string;
  credits: number;
  jobType: JobType;
  model?: string;
  resolution?: string;
  durationSec?: number;
  estCostIdr: number;
};

export type RetailPackage = (typeof pricing.retailPackages)[number];
export type AnnualPlan = (typeof pricing.annualPlans)[number];
export type BillingType = "retail" | "annual";

export const PRICING = pricing;
/** First-order offer ("Video Pertama"): one cheap Hemat video, once per account & contact. */
export const FIRST_ORDER = pricing.firstOrder;
export const VIDEO_ACTIONS: ActionCode[] = ["video_hemat_5", "video_hemat_10", "video_pro_10"];

export function getAction(code: string): Action | null {
  const a = (pricing.actions as Record<string, Omit<Action, "code">>)[code];
  return a ? ({ code: code as ActionCode, ...a } as Action) : null;
}

export function listVideoActions(): Action[] {
  return VIDEO_ACTIONS.map((c) => getAction(c)!).filter(Boolean);
}

export type PackageInfo = {
  code: string;
  name: string;
  billingType: BillingType;
  /** amount charged now (retail price or yearly price) */
  grossAmount: number;
  /** credits granted on settlement (monthly credits for annual plans) */
  credits: number;
  promoEligible: boolean;
  label: string;
};

export function getPackage(code: string): PackageInfo | null {
  if (code === FIRST_ORDER.code)
    return {
      code,
      name: FIRST_ORDER.name,
      billingType: "retail",
      grossAmount: FIRST_ORDER.priceIdr,
      credits: FIRST_ORDER.credits,
      promoEligible: FIRST_ORDER.promoEligible,
      label: `${FIRST_ORDER.name} (${FIRST_ORDER.tier}) — ${FIRST_ORDER.credits} Kredit`,
    };
  const r = pricing.retailPackages.find((p) => p.code === code);
  if (r)
    return {
      code: r.code,
      name: r.name,
      billingType: "retail",
      grossAmount: r.priceIdr,
      credits: r.credits,
      promoEligible: r.promoEligible,
      label: `${r.name} (${r.tier}) — ${r.credits} Kredit`,
    };
  const a = pricing.annualPlans.find((p) => p.code === code);
  if (a)
    return {
      code: a.code,
      name: a.name,
      billingType: "annual",
      grossAmount: a.yearlyPriceIdr,
      credits: a.monthlyCredits,
      promoEligible: a.promoEligible,
      label: `Langganan ${a.name} Tahunan — ${a.monthlyCredits} Kredit/bln`,
    };
  return null;
}

export function isPromoCodeFromConfig(code: string) {
  return pricing.promo.codes.map((c) => c.toUpperCase()).includes(code.trim().toUpperCase());
}

/** Price quote with the 10% promo/referral discount when eligible. */
export function quote(packageCode: string, discountApplies: boolean) {
  const pkg = getPackage(packageCode);
  if (!pkg) return null;
  const pct = discountApplies && pkg.promoEligible ? pricing.promo.discountPct : 0;
  const discountAmount = Math.round((pkg.grossAmount * pct) / 100);
  return { pkg, discountPct: pct, discountAmount, netAmount: pkg.grossAmount - discountAmount };
}

/**
 * Affiliate commission rate. Annual plans and the first-order offer carry their own flat
 * rate (`affiliateRate`), whatever the affiliate's tier; retail packages use the tier rate.
 */
export function commissionRate(tier: string, packageCode?: string | null) {
  if (packageCode === FIRST_ORDER.code) return FIRST_ORDER.affiliateRate;
  const plan = packageCode ? pricing.annualPlans.find((p) => p.code === packageCode) : undefined;
  if (plan && typeof plan.affiliateRate === "number") return plan.affiliateRate;
  const t = (pricing.affiliate.tiers as Record<string, { rate: number }>)[tier];
  return t ? t.rate : pricing.affiliate.tiers.general.rate;
}

export function commissionFor(netAmount: number, tier: string, packageCode?: string | null) {
  return Math.floor(netAmount * commissionRate(tier, packageCode));
}
