import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { ButtonLink } from "@/components/ui/Button";
import { PRICING } from "@/lib/pricing";
import { cn, formatRupiah } from "@/lib/format";

/** Compact retail QRIS teaser below the fold; full details live on /pricing. */
export function PricingTeaser() {
  const tripwire = PRICING.annualPlans.find((p) => p.isTripwire);
  const maxDiscount = Math.max(...PRICING.annualPlans.map((p) => p.discountPct ?? 0));
  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl py-section flex flex-col gap-gutter-lg">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">Bayar Eceran, Tanpa Langganan</h2>
          <p className="font-body text-body-md text-light-muted">Scan QRIS dari e-wallet atau m-banking apa pun. Kredit tidak hangus.</p>
        </div>
        <ButtonLink href="/pricing" variant="outline" iconRight="arrow_forward">
          Lihat semua paket
        </ButtonLink>
      </header>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
        {PRICING.retailPackages.map((p) => (
          <Link
            key={p.code}
            href={`/pricing?package=${p.code}`}
            className={cn(
              "group rounded-lg p-gutter-lg flex flex-col gap-gutter-sm transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary",
              p.highlight ? "bg-light-surface border-2 border-lime-hover shadow-sm" : "bg-light-surface-card border border-light-outline hover:border-light-outline-strong",
            )}
          >
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-headline text-title-lg text-light-on-surface">{p.name}</span>
              <span className={cn("px-2 py-0.5 rounded-full font-label text-label-sm", p.tier.startsWith("Pro") ? "bg-light-secondary text-light-on-secondary" : "bg-lime-soft text-light-on-primary-container")}>{p.tier}</span>
            </div>
            <span className="font-headline text-headline-md text-light-on-surface tabular-nums">{formatRupiah(p.priceIdr)}</span>
            <span className="font-body text-body-sm text-light-muted">
              {p.credits} kredit • {p.description}
            </span>
            <span className="mt-auto inline-flex items-center gap-1 font-label text-label-md text-light-on-surface group-hover:gap-2 transition-all">
              Beli via QRIS <Icon name="arrow_forward" className="text-body-lg" />
            </span>
          </Link>
        ))}
      </div>
      {tripwire ? (
        <Link
          href="/pricing?tab=annual"
          className="rounded-lg bg-light-secondary text-light-on-secondary px-gutter-lg py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm hover:bg-light-on-surface-container transition-colors duration-state-change"
        >
          <span className="inline-flex items-center gap-gutter-sm font-body text-body-md">
            <Icon name="local_offer" className="text-light-primary text-title-md" />
            Rutin bikin iklan? Langganan tahunan mulai <b className="font-label text-light-primary">{formatRupiah(tripwire.monthlyPriceIdr)}/bln</b> — hemat s/d {maxDiscount}%.
          </span>
          <span className="inline-flex items-center gap-1 font-label text-label-md">
            Lihat langganan <Icon name="arrow_forward" className="text-body-lg" />
          </span>
        </Link>
      ) : null}
    </section>
  );
}
