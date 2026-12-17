import type { Metadata } from "next";
import { PricingView, type PricingTab } from "@/components/pricing/PricingView";
import { PRICING } from "@/lib/pricing";
import { formatRupiah } from "@/lib/format";

const minRetail = Math.min(...PRICING.retailPackages.map((p) => p.priceIdr));
const maxDiscount = Math.max(...PRICING.annualPlans.map((p) => p.discountPct ?? 0));

export const metadata: Metadata = {
  title: "Harga & QRIS",
  description: `Paket eceran QRIS mulai ${formatRupiah(minRetail)} atau langganan tahunan hemat hingga ${maxDiscount}%. Tanpa kartu kredit.`,
};

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;
  const tab: PricingTab = one(sp.tab) === "annual" ? "annual" : "retail";
  const pkg = one(sp.package);
  const preview = one(sp.preview);
  return <PricingView key={`${tab}|${pkg ?? ""}`} initialTab={tab} initialPackage={pkg} previewId={preview && /^[0-9a-f-]{8,64}$/i.test(preview) ? preview : null} />;
}
