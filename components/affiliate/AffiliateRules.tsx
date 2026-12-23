import { Icon } from "@/components/ui/Icon";
import { PRICING } from "@/lib/pricing";
import { formatRupiah, cn } from "@/lib/format";

const A = PRICING.affiliate;
const tiers = Object.values(A.tiers);
const annualRates = [...new Set(PRICING.annualPlans.map((p) => Math.round(p.affiliateRate * 100)))].sort((a, b) => a - b);
const ANNUAL_RANGE = annualRates.length > 1 ? `${annualRates[0]}–${annualRates[annualRates.length - 1]}%` : `${annualRates[0]}%`;

export const COMMISSION_RANGE = `${Math.round(Math.min(...tiers.map((t) => t.rate)) * 100)}–${Math.round(Math.max(...tiers.map((t) => t.rate)) * 100)}%`;

export const AFFILIATE_RULES = [
  { icon: "sell", title: `Pembeli hemat ${A.buyerDiscountPct}%`, text: "Paket eceran, otomatis lewat link atau kode kamu." },
  {
    icon: "percent",
    title: `Komisi ${COMMISSION_RANGE}`,
    text: `Eceran: ${tiers.map((t) => `${t.label} ${Math.round(t.rate * 100)}%`).join(" · ")}. Tahunan: ${ANNUAL_RANGE}. Promo order pertama tanpa komisi.`,
  },
  { icon: "cookie", title: `Cookie ${A.cookieDays} hari`, text: "Klik terakhir yang dihitung." },
  { icon: "lock_clock", title: `Atribusi ${A.lockDays} hari`, text: "Repeat order pembeli tetap jadi komisimu." },
  { icon: "hourglass_top", title: `Holding ${A.holdingDays} hari`, text: "Lalu otomatis jadi Siap Cair." },
  {
    icon: "payments",
    title: `Cair tiap ${A.payoutDay}`,
    text: `Minimal ${formatRupiah(A.minWithdrawIdr)} ke bank atau e-wallet.`,
  },
];

export function AffiliateRulesGrid({ compact, className }: { compact?: boolean; className?: string }) {
  return (
    <ul className={cn("grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md", className)}>
      {AFFILIATE_RULES.map((r) => (
        <li key={r.title} className={cn("flex items-start gap-gutter-sm rounded-lg border border-light-outline bg-light-surface", compact ? "p-gutter-md" : "p-gutter-lg")}>
          <span className="w-9 h-9 shrink-0 rounded-full bg-lime-soft text-light-on-primary-container inline-flex items-center justify-center">
            <Icon name={r.icon} className="text-[20px]" />
          </span>
          <div className="flex flex-col gap-0.5">
            <span className="font-headline text-title-md text-light-on-surface">{r.title}</span>
            <span className="font-body text-body-sm text-light-muted">{r.text}</span>
          </div>
        </li>
      ))}
      <li className={cn("flex items-start gap-gutter-sm rounded-lg border border-dashed border-light-outline bg-light-surface-card sm:col-span-2 lg:col-span-3", compact ? "p-gutter-md" : "p-gutter-lg")}>
        <Icon name="gpp_maybe" className="text-[20px] text-light-muted mt-0.5" />
        <span className="font-body text-body-sm text-light-muted">
          Pembelian dengan kontak atau IP yang sama dengan pemilik kode tidak dapat komisi.
        </span>
      </li>
    </ul>
  );
}
