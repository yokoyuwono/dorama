"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Button } from "@/components/ui/Button";
import { SegmentedToggle } from "@/components/ui/SegmentedToggle";
import { useSession } from "@/components/providers/SessionProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { CheckoutModal, type CheckoutPaidResult, type CheckoutPreview } from "@/components/checkout/CheckoutModal";
import { ANNUAL_CODES, RETAIL_CODES } from "@/components/checkout/packages";
import { api } from "@/lib/api-client";
import { PRICING, getAction, getPackage, type ActionCode } from "@/lib/pricing";
import { cn, formatRupiah } from "@/lib/format";
import { PricingExtras } from "./PricingExtras";

export type PricingTab = "retail" | "annual";

const MAX_ANNUAL_DISCOUNT = Math.max(...PRICING.annualPlans.map((p) => p.discountPct ?? 0));
const TRIPWIRE = PRICING.annualPlans.find((p) => p.isTripwire) ?? null;

/** Harga & QRIS (harga_qris_kilatads_ai_veed_style) with a working retail/annual toggle. */
export function PricingView({ initialTab, initialPackage, previewId }: { initialTab: PricingTab; initialPackage: string | null; previewId: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const { user } = useSession();
  const validInitial = initialPackage && getPackage(initialPackage) ? initialPackage : null;
  const [tab, setTab] = useState<PricingTab>(validInitial ? (getPackage(validInitial)!.billingType as PricingTab) : initialTab);
  const [checkoutPkg, setCheckoutPkg] = useState<string | null>(validInitial);
  const [preview, setPreview] = useState<CheckoutPreview | null>(null);

  // Product context when coming from a preview (?preview=ID).
  useEffect(() => {
    if (!previewId) return;
    let alive = true;
    api<{ id: string; input: { productName: string }; imageUrl: string | null }>(`/api/preview/${previewId}`)
      .then((p) => alive && setPreview({ id: p.id, productName: p.input.productName, imageUrl: p.imageUrl, detail: "Dari hasil Free Preview" }))
      .catch(() => null);
    return () => {
      alive = false;
    };
  }, [previewId]);

  function changeTab(t: PricingTab) {
    setTab(t);
    const qs = new URLSearchParams();
    qs.set("tab", t);
    if (previewId) qs.set("preview", previewId);
    // Shallow URL update (no server round-trip); Next.js keeps the router in sync with history.replaceState.
    window.history.replaceState(null, "", `/pricing?${qs.toString()}`);
  }

  function onPaid(r: CheckoutPaidResult) {
    setCheckoutPkg(null);
    const pkg = getPackage(r.packageCode);
    toast({
      tone: "success",
      title: `Pembayaran berhasil! +${r.creditsAdded} kredit`,
      description: pkg?.billingType === "annual" ? `Langganan ${pkg.name} aktif. Kredit diisi ulang tiap bulan.` : "Kredit siap dipakai untuk render.",
    });
    const back = r.previewId ?? previewId;
    router.push(back ? `/preview/${back}#render` : "/");
  }

  const packageCodes = useMemo(() => (checkoutPkg && ANNUAL_CODES.includes(checkoutPkg) ? ANNUAL_CODES : RETAIL_CODES), [checkoutPkg]);

  return (
    <>
      <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pt-gutter-lg pb-gutter-xl flex flex-col gap-gutter-lg">
        {preview ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm rounded-lg bg-light-surface-card border border-light-outline px-gutter-md py-2.5">
            <span className="inline-flex items-center gap-gutter-sm min-w-0">
              {preview.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview.imageUrl} alt="" className="w-8 h-10 rounded object-cover border border-light-outline shrink-0" />
              ) : null}
              <span className="font-body text-body-sm text-light-muted truncate">
                Beli kredit untuk render <b className="font-label text-light-on-surface">{preview.productName}</b>
              </span>
            </span>
            <Link href={`/preview/${preview.id}`} className="inline-flex items-center gap-1 font-label text-label-md text-light-on-surface hover:text-light-muted">
              <Icon name="arrow_back" className="text-body-lg" />
              Kembali ke preview
            </Link>
          </div>
        ) : null}

        <header className="flex flex-col items-center text-center gap-gutter-sm max-w-3xl mx-auto">
          <span className="inline-flex items-center gap-gutter-xs px-3 py-1 rounded-full bg-lime-soft text-light-on-primary-container font-label text-label-sm">
            <Icon name="qr_code_2" className="text-body-md" />
            Tanpa Kartu Kredit • Bayar Instan Pakai QRIS
          </span>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">Pilih Paket Sesuai Kebutuhan Iklanmu</h1>
          <p className="font-body text-body-md text-light-muted text-pretty">
            Mulai eceran tanpa langganan bulanan, atau hemat hingga {MAX_ANNUAL_DISCOUNT}% untuk agensi dan brand.
            {user ? (
              <>
                {" "}
                Saldo kamu sekarang <b className="font-label text-light-on-surface tabular-nums">{user.credits} kredit</b>.
              </>
            ) : null}
          </p>
          <SegmentedToggle<PricingTab>
            ariaLabel="Pilih skema paket"
            value={tab}
            onChange={changeTab}
            className="mt-1 max-w-full flex-wrap justify-center"
            options={[
              { value: "retail", label: "Paket Eceran (QRIS)", icon: "qr_code_2" },
              { value: "annual", label: "Langganan Tahunan", icon: "event_repeat", badge: `Diskon s/d ${MAX_ANNUAL_DISCOUNT}%` },
            ]}
          />
        </header>

        {tab === "retail" ? (
          <div role="tabpanel" aria-label="Paket Eceran (QRIS)" className="flex flex-col gap-gutter-md animate-fade-in">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-stretch">
              {PRICING.retailPackages.map((p) => (
                <RetailCard key={p.code} pkg={p} onBuy={() => setCheckoutPkg(p.code)} />
              ))}
            </div>
            {TRIPWIRE ? (
              <button
                type="button"
                onClick={() => changeTab("annual")}
                className="group rounded-lg border border-dashed border-light-outline-strong px-gutter-lg py-2.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-sm text-left hover:bg-light-surface-card transition-colors duration-state-change"
              >
                <span className="inline-flex items-center gap-gutter-sm font-body text-body-md text-light-on-surface">
                  <Icon name="local_offer" className="text-title-md text-lime-hover" />
                  Rutin bikin iklan tiap bulan? <b className="font-label">Paket {TRIPWIRE.name} {formatRupiah(TRIPWIRE.monthlyPriceIdr)}/bln</b>
                </span>
                <span className="inline-flex items-center gap-1 font-label text-label-md text-light-muted group-hover:text-light-on-surface">
                  Lihat langganan <Icon name="arrow_forward" className="text-body-lg" />
                </span>
              </button>
            ) : null}
          </div>
        ) : (
          <div role="tabpanel" aria-label="Langganan Tahunan" className="flex flex-col gap-gutter-md animate-fade-in">
            {TRIPWIRE ? <TripwireBanner plan={TRIPWIRE} onBuy={() => setCheckoutPkg(TRIPWIRE.code)} /> : null}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-center">
              {PRICING.annualPlans
                .filter((p) => !p.isTripwire)
                .map((p) => (
                  <AnnualCard key={p.code} plan={p} onBuy={() => setCheckoutPkg(p.code)} />
                ))}
            </div>
            <p className="font-body text-body-sm text-light-muted text-center">
              Dibayar sekali per tahun via QRIS • kredit diisi ulang otomatis tiap {PRICING.subscription.periodDays} hari • semua paket tanpa watermark.
            </p>
          </div>
        )}
      </section>

      <PricingExtras />

      <CheckoutModal open={!!checkoutPkg} onClose={() => setCheckoutPkg(null)} initialPackageCode={checkoutPkg ?? undefined} packageCodes={packageCodes} preview={preview} onPaid={onPaid} />
    </>
  );
}

type Retail = (typeof PRICING.retailPackages)[number];
type Annual = (typeof PRICING.annualPlans)[number];

function CheckItem({ children, filled }: { children: ReactNode; filled?: boolean }) {
  return (
    <li className="flex items-start gap-gutter-sm">
      <Icon name="check_circle" fill={filled} className="text-light-on-surface text-title-lg shrink-0" />
      <span className="font-body text-body-md text-light-on-surface">{children}</span>
    </li>
  );
}

function RetailCard({ pkg, onBuy }: { pkg: Retail; onBuy: () => void }) {
  const rec = getAction(pkg.recommendedAction as ActionCode);
  const imageAd = getAction("image_ad");
  const perCredit = Math.round(pkg.priceIdr / pkg.credits);
  return (
    <article
      className={cn(
        "relative h-full rounded-lg p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg",
        pkg.highlight ? "bg-light-surface border-2 border-lime-hover shadow-sm" : "bg-light-surface-card border border-light-outline",
      )}
    >
      {pkg.highlight ? (
        <span className="absolute -top-3 left-gutter-lg inline-flex items-center gap-gutter-xs px-3 py-0.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm">
          <Icon name="star" fill className="text-body-md" />
          Paling Laris
        </span>
      ) : null}
      <header className="flex flex-col gap-gutter-xs">
        <div className="flex items-center justify-between gap-gutter-sm">
          <h2 className="font-headline text-headline-md text-light-on-surface">{pkg.name}</h2>
          <span className={cn("px-2.5 py-0.5 rounded-full font-label text-label-sm", pkg.tier.startsWith("Pro") ? "bg-light-secondary text-light-on-secondary" : "bg-lime-soft text-light-on-primary-container")}>{pkg.tier}</span>
        </div>
        <p className={cn("font-label text-label-lg tabular-nums", pkg.highlight ? "text-light-on-surface" : "text-light-muted")}>{pkg.credits} Kredit • Sekali Bayar</p>
      </header>
      <div className="pb-gutter-md border-b border-light-outline flex flex-col gap-0.5">
        <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">{formatRupiah(pkg.priceIdr)}</span>
        <span className="font-body text-body-sm text-light-muted tabular-nums">≈ {formatRupiah(perCredit)} / kredit</span>
      </div>
      <div className="flex flex-col gap-gutter-sm flex-1">
        <p className="font-label text-label-md text-light-on-surface">{pkg.description}</p>
        <ul className="flex flex-col gap-gutter-sm">
          {pkg.features.map((f) => (
            <CheckItem key={f} filled={pkg.highlight}>
              {f}
            </CheckItem>
          ))}
          <CheckItem filled={pkg.highlight}>Kredit aktif selamanya, tidak hangus</CheckItem>
        </ul>
        {rec && imageAd ? (
          <p className="mt-auto font-body text-body-sm text-light-muted">
            Setara {Math.floor(pkg.credits / rec.credits)}× {rec.shortLabel ?? rec.label} atau {Math.floor(pkg.credits / imageAd.credits)}× Foto Iklan
          </p>
        ) : null}
      </div>
      <Button variant={pkg.highlight ? "primary" : "outline"} size="lg" icon="qr_code_2" onClick={onBuy} className="w-full">
        Beli via QRIS
      </Button>
    </article>
  );
}

function AnnualCard({ plan, onBuy }: { plan: Annual; onBuy: () => void }) {
  return (
    <article
      className={cn(
        "rounded-lg p-gutter-lg flex flex-col gap-gutter-md",
        plan.highlight ? "bg-light-surface border-2 border-lime-hover lg:py-gutter-xl shadow-sm" : "bg-light-surface-card border border-light-outline",
      )}
    >
      {plan.highlight ? (
        <div className="self-start inline-flex items-center gap-gutter-xs px-3 py-0.5 rounded-full bg-lime-soft text-light-on-primary-container">
          <Icon name="star" fill className="text-body-md" />
          <span className="font-label text-label-sm">Paling Laris</span>
        </div>
      ) : null}
      <header className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-gutter-sm">
          <h2 className="font-headline text-headline-md text-light-on-surface">{plan.name}</h2>
          {plan.discountPct ? <span className="px-2.5 py-0.5 rounded-full bg-lime-soft text-light-on-primary-container font-label text-label-sm">Diskon {plan.discountPct}%</span> : null}
        </div>
        <p className={cn("font-label text-label-md tabular-nums", plan.highlight ? "text-light-on-surface" : "text-light-muted")}>{plan.monthlyCredits} Kredit / bulan</p>
      </header>
      <div className="flex flex-col gap-0.5 pb-gutter-sm border-b border-light-outline">
        {plan.anchorMonthlyIdr ? (
          <span className="font-body text-body-sm text-light-muted line-through tabular-nums">
            <span className="sr-only">Harga normal </span>
            {formatRupiah(plan.anchorMonthlyIdr)}
          </span>
        ) : null}
        <div className="flex items-baseline gap-gutter-xs">
          <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">{formatRupiah(plan.monthlyPriceIdr)}</span>
          <span className="font-body text-body-md text-light-muted">/bln</span>
        </div>
        <span className="font-body text-body-sm text-light-muted tabular-nums">Ditagih {formatRupiah(plan.yearlyPriceIdr)}/tahun</span>
      </div>
      <ul className="flex flex-col gap-gutter-xs flex-1">
        {plan.features.map((f) => (
          <CheckItem key={f} filled={plan.highlight}>
            {f}
          </CheckItem>
        ))}
      </ul>
      <Button variant={plan.highlight ? "primary" : "outline"} size="lg" onClick={onBuy} className="w-full">
        {plan.highlight ? `Mulai Paket ${plan.name}` : `Pilih ${plan.name.split(" ")[0]}`}
      </Button>
    </article>
  );
}

function TripwireBanner({ plan, onBuy }: { plan: Annual; onBuy: () => void }) {
  return (
    <article className="bg-light-surface-card border border-light-outline rounded-lg px-gutter-lg sm:px-gutter-xl py-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-md">
      <div className="flex items-center gap-gutter-md">
        <span className="w-8 h-8 rounded-full bg-lime-soft text-light-on-primary-container inline-flex items-center justify-center shrink-0">
          <Icon name="local_offer" className="text-title-md" />
        </span>
        <p className="font-body text-body-md text-light-on-surface tabular-nums text-balance">
          Baru mau coba dulu? Ambil{" "}
          <span className="font-label text-label-lg">
            Paket {plan.name} {formatRupiah(plan.monthlyPriceIdr)}/bln
          </span>{" "}
          (Bayar {formatRupiah(plan.yearlyPriceIdr)}/tahun) dapat {plan.monthlyCredits} Kredit/bulan + Unlimited Hook.
        </p>
      </div>
      <Button variant="dark" onClick={onBuy} className="shrink-0">
        Ambil Promo {formatRupiah(plan.monthlyPriceIdr, { compact: true })}
      </Button>
    </article>
  );
}
