import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { PRICING } from "@/lib/pricing";
import { formatRupiah } from "@/lib/format";
import { AffiliateRulesGrid, COMMISSION_RANGE } from "./AffiliateRules";

/** Logged-out program page: pitch, example earnings, rules, login CTA. */
export function AffiliateLanding() {
  const A = PRICING.affiliate;
  const pro = PRICING.retailPackages.find((p) => p.code === "pro") ?? PRICING.retailPackages[0];
  const net = Math.round(pro.priceIdr * (1 - A.buyerDiscountPct / 100));
  const general = A.tiers.general.rate;
  const example = Math.floor(net * general);

  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl">
      <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-gutter-xl items-center">
        <div className="flex flex-col gap-gutter-md">
          <span className="self-start px-3 py-1 rounded-full bg-lime-soft text-light-on-primary-container font-label text-label-sm">
            Komisi {COMMISSION_RANGE} • Pembeli Diskon {A.buyerDiscountPct}% • Lock {A.lockDays} Hari
          </span>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface text-balance">
            Program Affiliate KilatAds AI — ajak seller, dapat komisi tiap mereka top up
          </h1>
          <p className="font-body text-body-lg text-light-muted text-pretty">
            Bagikan link <span className="font-label text-light-on-surface">kilatads.id/?ref=KODEMU</span> ke grup seller TikTok, Shopee, atau komunitas UMKM. Pembeli hemat {A.buyerDiscountPct}%, kamu dapat komisi otomatis — termasuk repeat order selama {A.lockDays} hari.
          </p>
          <div className="flex flex-col sm:flex-row gap-gutter-sm">
            <ButtonLink href="/masuk?next=/affiliate&mode=daftar" size="lg" iconRight="arrow_forward">
              Daftar Jadi Affiliate
            </ButtonLink>
            <ButtonLink href="/masuk?next=/affiliate" size="lg" variant="outline">
              Sudah punya akun? Masuk
            </ButtonLink>
          </div>
        </div>

        <div className="bg-light-surface border-2 border-lime-hover rounded-lg p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
          <span className="font-label text-label-md text-light-muted">Contoh perhitungan komisi</span>
          <dl className="flex flex-col divide-y divide-light-outline">
            <div className="flex justify-between py-2">
              <dt className="font-body text-body-md text-light-muted">{pro.name} ({pro.tier})</dt>
              <dd className="font-label text-label-lg tabular-nums">{formatRupiah(pro.priceIdr)}</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="font-body text-body-md text-light-muted">Diskon pembeli {A.buyerDiscountPct}%</dt>
              <dd className="font-label text-label-lg tabular-nums text-emerald-deep">− {formatRupiah(pro.priceIdr - net)}</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="font-body text-body-md text-light-muted">Nilai bersih</dt>
              <dd className="font-label text-label-lg tabular-nums">{formatRupiah(net)}</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="font-label text-label-lg text-light-on-surface">Komisi kamu ({Math.round(general * 100)}%)</dt>
              <dd className="font-headline text-title-lg tabular-nums text-light-on-surface">{formatRupiah(example)}</dd>
            </div>
          </dl>
          <p className="inline-flex items-start gap-1.5 font-body text-body-sm text-light-muted">
            <Icon name="info" className="text-[16px] mt-0.5" />
            Partner aktif bisa naik ke tier {Math.round(A.tiers.partner.rate * 100)}%. Langganan tahunan = komisi lebih besar.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-gutter-md">
        <h2 className="font-headline text-headline-md text-light-on-surface">Aturan main yang transparan</h2>
        <AffiliateRulesGrid />
      </div>
    </section>
  );
}
