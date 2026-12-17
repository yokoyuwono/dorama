/** Client-safe helpers for presenting packages (all numbers come from config/pricing.json). */
import { PRICING, getAction, getPackage } from "@/lib/pricing";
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
};

export function packageView(code: string): PackageView | null {
  const pkg = getPackage(code);
  if (!pkg) return null;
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
      subLabel: `${r.credits} kredit • ${r.description}`,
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
    subLabel: `${formatRupiah(a.monthlyPriceIdr)}/bln • ${a.monthlyCredits} kredit/bln (reset bulanan)`,
    highlight: a.highlight,
    promoEligible: a.promoEligible,
  };
}

/**
 * Retail package to preselect for an action: the one whose recommendedAction matches,
 * otherwise the smallest package with credits ≥ required.
 */
export function recommendPackageFor(actionCode: string, required?: number): string {
  const need = required ?? getAction(actionCode)?.credits ?? 0;
  const rec = PRICING.retailPackages.find((p) => p.recommendedAction === actionCode);
  if (rec && rec.credits >= need) return rec.code;
  const sorted = [...PRICING.retailPackages].sort((a, b) => a.credits - b.credits);
  return (sorted.find((p) => p.credits >= need) ?? sorted[sorted.length - 1]).code;
}

/** Cheapest retail price that covers an action (for "Mulai Rp 39.000" hints). */
export function cheapestPackageFor(actionCode: string) {
  const code = recommendPackageFor(actionCode);
  return packageView(code);
}
