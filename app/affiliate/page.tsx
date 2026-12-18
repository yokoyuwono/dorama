import type { Metadata } from "next";
import { AffiliateDashboard } from "@/components/affiliate/AffiliateDashboard";
import { COMMISSION_RANGE } from "@/components/affiliate/AffiliateRules";
import { PRICING } from "@/lib/pricing";

const A = PRICING.affiliate;

export const metadata: Metadata = {
  title: "Program Affiliate",
  description: `Bagikan link referral KilatAds AI: pembeli diskon ${A.buyerDiscountPct}%, kamu dapat komisi ${COMMISSION_RANGE} termasuk repeat order ${A.lockDays} hari. Pencairan tiap ${A.payoutDay}.`,
};

export default function AffiliatePage() {
  return <AffiliateDashboard />;
}
