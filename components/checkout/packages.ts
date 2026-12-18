/** Client-safe helpers for presenting packages (all numbers come from config/pricing.json). */
import { FIRST_ORDER, PRICING, getAction, getPackage } from "@/lib/pricing";
import { formatRupiah } from "@/lib/format";

export const RETAIL_CODES = PRICING.retailPackages.map((p) => p.code);
export const ANNUAL_CODES = PRICING.annualPlans.map((p) => p.code);

export type PackageView = {
  code: string;
  billingType: "retail" | "annual";
  name: string;
  /** "Hemat 768p", "Pro 1080p", "Tahunan" */
  tier: string;
  description: string;
  credits: number;
  creditsLabel: string;
  grossAmount: number;
  priceLabel: string;
  priceSuffix: string;
  subLabel: string;
  highlight: boolean;
  promoEligible: boolean;
  /** strikethrough "normal" price (first-order offer) */
  compareAtLabel?: string;
  badge?: string;
};

export function packageView(code: string): PackageView | null {
  const pkg = getPackage(code);
  if (!pkg) return null;
  if (code === FIRST_ORDER.code) {
    return {
      code,
      billingType: "retail",
      name: FIRST_ORDER.name,
      tier: FIRST_ORDER.tier,
      description: FIRST_ORDER.description,
      credits: FIRST_ORDER.credits,
      creditsLabel: `${FIRST_ORDER.credits} Kredit`,
      grossAmount: FIRST_ORDER.priceIdr,
      priceLabel: formatRupiah(FIRST_ORDER.priceIdr),
      priceSuffix: "",
      subLabel: FIRST_ORDER.description,
      highlight: false,
      promoEligible: FIRST_ORDER.promoEligible,
      compareAtLabel: formatRupiah(FIRST_ORDER.compareAtIdr),
      badge: "Order Pertama",
    };
  }
  const r = PRICING.retailPackages.find((p) => p.code === code);
  if (r) {
    return {
      code,
      billingType: "retail",
      name: r.name,
      tier: r.tier,
      description: r.description,
      credits: r.credits,
      creditsLabel: `${r.credits} Kredit`,
      grossAmount: r.priceIdr,
      priceLabel: formatRupiah(r.priceIdr),
      priceSuffix: "",
      subLabel: r.description,
      highlight: r.highlight,
      promoEligible: r.promoEligible,
    };
  }
  const a = PRICING.annualPlans.find((p) => p.code === code)!;
  return {
    code,
    billingType: "annual",
    name: a.isTripwire ? `Paket ${a.name}` : `Langganan ${a.name}`,
    tier: "Tahunan",
    description: a.features[0] ?? "",
    credits: a.monthlyCredits,
    creditsLabel: `${a.monthlyCredits} Kredit/bln`,
    grossAmount: a.yearlyPriceIdr,
    priceLabel: formatRupiah(a.yearlyPriceIdr),
    priceSuffix: "/tahun",
    subLabel: `${formatRupiah(a.monthlyPriceIdr)}/bln · ${a.monthlyCredits} kredit/bln`,
    highlight: a.highlight,
    promoEligible: a.promoEligible,
  };
}

/**
 * Retail package to preselect for an action: the first-order offer when it is open and covers
 * the action, else the one whose recommendedAction matches, else the smallest package with
 * credits ≥ required.
 */
export function recommendPackageFor(actionCode: string, required?: number, firstOrder = false): string {
  const need = required ?? getAction(actionCode)?.credits ?? 0;
  if (firstOrder && FIRST_ORDER.action === actionCode && FIRST_ORDER.credits >= need) return FIRST_ORDER.code;
  const rec = PRICING.retailPackages.find((p) => p.recommendedAction === actionCode);
  if (rec && rec.credits >= need) return rec.code;
  const sorted = [...PRICING.retailPackages].sort((a, b) => a.credits - b.credits);
  return (sorted.find((p) => p.credits >= need) ?? sorted[sorted.length - 1]).code;
}

/** Cheapest retail price that covers an action (for "Mulai Rp 39.000" hints). */
export function cheapestPackageFor(actionCode: string, firstOrder = false) {
  return packageView(recommendPackageFor(actionCode, undefined, firstOrder));
}
