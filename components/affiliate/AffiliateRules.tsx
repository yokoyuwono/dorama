import { Icon } from "@/components/ui/Icon";
import { PRICING } from "@/lib/pricing";
import { formatRupiah, cn } from "@/lib/format";

const A = PRICING.affiliate;
const tiers = Object.values(A.tiers);
export const COMMISSION_RANGE = `${Math.round(Math.min(...tiers.map((t) => t.rate)) * 100)}–${Math.round(Math.max(...tiers.map((t) => t.rate)) * 100)}%`;

export const AFFILIATE_RULES = [
  { icon: "sell", title: `Pembeli hemat ${A.buyerDiscountPct}%`, text: "Diskon otomatis untuk paket eceran & tahunan yang eligible saat pakai link / kode kamu." },
  {
    icon: "percent",
    title: `Komisi ${COMMISSION_RANGE}`,
    text: `${tiers.map((t) => `${t.label} ${Math.round(t.rate * 100)}%`).join(" · ")} dari nilai bersih transaksi — dihitung otomatis.`,
  },
  { icon: "cookie", title: `Cookie ${A.cookieDays} hari`, text: "Klik terakhir yang dihitung. Pembeli boleh checkout kapan saja dalam periode ini." },
  { icon: "lock_clock", title: `Atribusi ${A.lockDays} hari`, text: "Setelah transaksi pertama, pembeli terkunci ke kode kamu — repeat order tetap jadi komisi." },
  { icon: "hourglass_top", title: `Holding ${A.holdingDays} hari`, text: "Komisi ditahan sebentar untuk antisipasi refund, lalu otomatis Siap Cair." },
  {
    icon: "payments",
    title: `Cair tiap ${A.payoutDay}`,
    text: `Minimal penarikan ${formatRupiah(A.minWithdrawIdr)} ke rekening bank atau e-wallet.`,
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
          Self-referral (pembelian dengan WhatsApp, email, atau IP yang sama dengan pemilik kode) otomatis diblokir dan tidak menghasilkan komisi.
        </span>
      </li>
    </ul>
  );
}
