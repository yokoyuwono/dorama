"use client";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { CopyButton } from "@/components/ui/CopyButton";
import { Icon } from "@/components/ui/Icon";
import { useSession } from "@/components/providers/SessionProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { api, ApiError } from "@/lib/api-client";
import { cn, formatDate, formatRupiah } from "@/lib/format";
import { PRICING } from "@/lib/pricing";
import { AffiliateLanding } from "./AffiliateLanding";
import { AffiliateRulesGrid, COMMISSION_RANGE } from "./AffiliateRules";
import { JoinAffiliateCard } from "./JoinAffiliateCard";
import { WithdrawModal } from "./WithdrawModal";
import { maskAccount, type AffiliateDashboardResponse, type CommissionRow, type CommissionStatus, type WithdrawalRow } from "./types";

type Joined = Extract<AffiliateDashboardResponse, { tierLabel: string }>;

export function AffiliateDashboard() {
  const { user, loading } = useSession();
  const [data, setData] = useState<AffiliateDashboardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const userId = user?.id ?? null;

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    api<AffiliateDashboardResponse>("/api/affiliate")
      .then((d) => {
        if (!alive) return;
        setData(d);
        setError(null);
      })
      .catch((e) => alive && setError(e instanceof ApiError ? e.message : "Gagal memuat dashboard affiliate."));
    return () => {
      alive = false;
    };
  }, [userId, reload]);

  const refetch = useCallback(() => setReload((n) => n + 1), []);

  if (loading) return <DashboardSkeleton />;
  if (!user) return <AffiliateLanding />;
  if (error && !data)
    return (
      <section className="max-w-[640px] w-full mx-auto px-gutter-md py-section flex flex-col items-center text-center gap-gutter-md">
        <Icon name="cloud_off" className="text-[40px] text-light-muted" />
        <p className="font-body text-body-md text-light-muted">{error}</p>
        <Button variant="dark" icon="refresh" onClick={refetch}>
          Coba lagi
        </Button>
      </section>
    );
  if (!data) return <DashboardSkeleton />;
  if (!data.affiliate) return <JoinAffiliateCard suggestedCode={data.suggestedCode} defaultPayoutName={data.defaultPayoutName} onJoined={setData} />;
  return <JoinedDashboard data={data} refetch={refetch} />;
}

function JoinedDashboard({ data, refetch }: { data: Joined; refetch: () => void }) {
  const toast = useToast();
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const { affiliate, balances, clicks, commissions, withdrawals, pendingWithdrawal, rules } = data;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const link = `${origin}/?ref=${affiliate.code}`;
  const shareText = `Bikin video iklan UGC pakai AI cuma dari 1 foto produk, bayar QRIS. Pakai link aku biar dapat diskon ${rules.buyerDiscountPct}%: ${link}`;
  const min = rules.minWithdrawIdr;
  const shortfall = Math.max(0, min - balances.available);

  const withdrawHint = pendingWithdrawal
    ? `Penarikan ${formatRupiah(pendingWithdrawal.amount)} sedang diproses — cair ${rules.payoutDay}, ${formatDate(data.nextPayoutDate)}.`
    : shortfall > 0
      ? `Minimal ${formatRupiah(min)}. Kurang ${formatRupiah(shortfall)} lagi.`
      : `Cair hari ${rules.payoutDay}, ${formatDate(data.nextPayoutDate)}.`;

  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pt-gutter-lg pb-gutter-xl flex flex-col gap-gutter-lg">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-sm">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">Dashboard Partner Affiliate</h1>
          <p className="font-body text-body-md text-light-muted">
            Pantau klik link referral, komisi yang sedang ditahan, dan cairkan saldo ke rekening atau e-wallet Anda.
          </p>
        </div>
        <div className="flex flex-wrap gap-gutter-xs self-start sm:self-auto">
          <Badge tone="dark" icon="workspace_premium">
            Tier {data.tierLabel}
          </Badge>
          <span className="px-3 py-1 rounded-full bg-lime-soft text-light-on-primary-container font-label text-label-sm">
            Komisi {COMMISSION_RANGE} • Pembeli Diskon {rules.buyerDiscountPct}% • Lock {rules.lockDays} Hari
          </span>
        </div>
      </header>

      {/* KPI cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
        <article className="h-full bg-light-surface-card border border-light-outline rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <KpiHead label="Total Klik Link" icon="ads_click" />
          <div className="flex items-baseline flex-wrap gap-gutter-sm">
            <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">{clicks.total.toLocaleString("id-ID")}</span>
            <span className="px-2 py-0.5 rounded-full bg-lime-soft text-light-on-primary-container font-label text-label-sm">+{clicks.last7d} minggu ini</span>
          </div>
          <span className="font-body text-body-sm text-light-muted">Unik per perangkat / 24 jam. Klik kamu sendiri tidak dihitung.</span>
        </article>

        <article className="h-full bg-light-surface-card border border-light-outline rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <KpiHead label={`Komisi Tertahan (${rules.holdingDays} Hari)`} icon="schedule" />
          <div className="flex items-baseline flex-wrap gap-gutter-sm">
            <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">{formatRupiah(balances.holding)}</span>
            <span className="font-body text-body-sm text-light-muted">Menunggu kliring</span>
          </div>
          <span className="font-body text-body-sm text-light-muted">
            Sudah dicairkan: <strong className="text-light-on-surface tabular-nums">{formatRupiah(balances.paid)}</strong>
          </span>
        </article>

        <article className="h-full bg-light-surface border-2 border-lime-hover rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm shadow-sm">
          <KpiHead label="Saldo Siap Cair" icon="account_balance_wallet" highlight />
          <div className="flex flex-col gap-gutter-sm">
            <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">{formatRupiah(balances.available)}</span>
            <Button
              size="md"
              className="w-full py-2.5"
              disabled={!data.canWithdraw}
              onClick={() => setWithdrawOpen(true)}
              aria-describedby="withdraw-hint"
            >
              Tarik Saldo (Min. {formatRupiah(min, { compact: true })})
            </Button>
            <span id="withdraw-hint" className={cn("font-body text-body-sm", pendingWithdrawal ? "text-sky-700" : "text-light-muted")}>
              {withdrawHint}
            </span>
          </div>
        </article>
      </div>

      {/* Referral link */}
      <article className="bg-light-surface-card border border-light-outline rounded-lg p-gutter-lg flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-1 shrink-0">
          <h2 className="font-headline text-title-md text-light-on-surface">Link Referral Anda</h2>
          <span className="font-body text-body-sm text-light-muted">
            Kode <strong className="font-label text-light-on-surface tracking-wider">{affiliate.code}</strong> · bisa juga diketik di kolom Kode Promo saat checkout
          </span>
        </div>
        <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm lg:max-w-2xl">
          <input
            type="text"
            readOnly
            value={link}
            aria-label="Link Referral Affiliate"
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 min-w-0 rounded-full border border-light-outline bg-light-surface px-gutter-md py-2.5 font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-secondary"
          />
          <CopyButton text={link} label="Salin Link" copiedLabel="Tersalin!" variant="dark" size="md" className="py-2.5" />
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => toast({ tone: "info", title: "Membuka WhatsApp…" })}
            className="inline-flex items-center justify-center gap-gutter-xs rounded-full bg-emerald-deep text-white px-gutter-lg py-2.5 font-label text-label-md hover:opacity-90 transition-opacity duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary"
          >
            <Icon name="share" className="text-[18px]" />
            Bagikan ke WhatsApp
          </a>
        </div>
      </article>

      <CommissionHistory rows={commissions} />
      <WithdrawalHistory rows={withdrawals} payoutDay={rules.payoutDay} nextPayoutDate={data.nextPayoutDate} />

      <div className="flex flex-col gap-gutter-md">
        <h2 className="font-headline text-title-lg text-light-on-surface">Aturan Program</h2>
        <AffiliateRulesGrid compact />
      </div>

      <WithdrawModal
        open={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        affiliate={affiliate}
        available={balances.available}
        onDone={() => {
          refetch();
          toast({ tone: "success", title: "Penarikan diajukan", description: `Dicairkan hari ${PRICING.affiliate.payoutDay}.` });
        }}
      />
    </section>
  );
}

function KpiHead({ label, icon, highlight }: { label: string; icon: string; highlight?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-gutter-sm">
      <span className={cn("font-label text-label-md", highlight ? "text-light-on-surface" : "text-light-muted")}>{label}</span>
      <span
        className={cn(
          "w-8 h-8 rounded-full inline-flex items-center justify-center",
          highlight ? "bg-lime-soft text-light-on-primary-container" : "bg-light-surface-container text-light-on-surface-container",
        )}
      >
        <Icon name={icon} className="text-[20px]" />
      </span>
    </div>
  );
}

function statusBadge(c: Pick<CommissionRow, "status" | "availableAt">): { tone: BadgeTone; label: string } {
  const map: Record<CommissionStatus, { tone: BadgeTone; label: string }> = {
    holding: { tone: "neutral", label: `Tertahan s/d ${formatDate(c.availableAt)}` },
    available: { tone: "lime", label: "Siap Cair" },
    requested: { tone: "info", label: "Diproses" },
    paid: { tone: "success", label: "Dibayar" },
  };
  return map[c.status] ?? { tone: "neutral", label: c.status };
}

function CommissionHistory({ rows }: { rows: CommissionRow[] }) {
  return (
    <article className="bg-light-surface border border-light-outline rounded-lg overflow-hidden flex flex-col">
      <header className="px-gutter-lg py-gutter-md border-b border-light-outline flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm bg-light-surface-card">
        <div className="flex flex-col">
          <h2 className="font-headline text-title-md text-light-on-surface">Riwayat Komisi</h2>
          <p className="font-body text-body-sm text-light-muted">Pembelian paket melalui link / kode referral Anda. Komisi dihitung otomatis dari nilai bersih.</p>
        </div>
        {rows.length ? <Badge tone="neutral">{rows.length} transaksi</Badge> : null}
      </header>

      {rows.length === 0 ? (
        <div className="p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm py-section">
          <span className="w-12 h-12 rounded-full bg-light-surface-container text-light-on-surface-container inline-flex items-center justify-center">
            <Icon name="receipt_long" className="text-[26px]" />
          </span>
          <h3 className="font-headline text-title-md text-light-on-surface">Belum ada transaksi komisi</h3>
          <p className="font-body text-body-md text-light-muted max-w-md text-pretty">
            Bagikan link referral Anda ke grup seller TikTok, Shopee, atau komunitas UMKM untuk mulai mendapatkan komisi {COMMISSION_RANGE} setiap pembelian.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline bg-light-surface-card">
                  {["Tanggal", "Pembeli", "Paket Dibeli", "Nominal Bersih", "%", "Komisi", "Status"].map((h, i) => (
                    <th key={h} scope="col" className={cn("px-gutter-lg py-3 font-label text-label-sm text-light-muted", i >= 3 && i <= 5 && "text-right")}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline">
                {rows.map((c) => {
                  const b = statusBadge(c);
                  return (
                    <tr key={c.id}>
                      <td className="px-gutter-lg py-3 font-body text-body-md text-light-on-surface tabular-nums whitespace-nowrap">{formatDate(c.createdAt)}</td>
                      <td className="px-gutter-lg py-3 font-body text-body-sm text-light-muted">{c.buyer}</td>
                      <td className="px-gutter-lg py-3">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md text-light-on-surface">{c.packageName}</span>
                          <span className="font-body text-body-sm text-light-muted">{c.packageDetail}</span>
                        </div>
                      </td>
                      <td className="px-gutter-lg py-3 text-right font-body text-body-md text-light-on-surface tabular-nums whitespace-nowrap">{formatRupiah(c.netAmount)}</td>
                      <td className="px-gutter-lg py-3 text-right font-body text-body-md text-light-muted tabular-nums">{c.ratePct}%</td>
                      <td className="px-gutter-lg py-3 text-right font-label text-label-lg text-light-on-surface tabular-nums whitespace-nowrap">{formatRupiah(c.commissionAmount)}</td>
                      <td className="px-gutter-lg py-3">
                        <Badge tone={b.tone} className="whitespace-nowrap">
                          {b.label}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {/* Mobile cards */}
          <ul className="md:hidden divide-y divide-light-outline">
            {rows.map((c) => {
              const b = statusBadge(c);
              return (
                <li key={c.id} className="p-gutter-md flex flex-col gap-gutter-xs">
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <div className="flex flex-col min-w-0">
                      <span className="font-label text-label-lg text-light-on-surface">{c.packageName}</span>
                      <span className="font-body text-body-sm text-light-muted">{c.packageDetail}</span>
                    </div>
                    <span className="font-headline text-title-md text-light-on-surface tabular-nums shrink-0">{formatRupiah(c.commissionAmount)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-gutter-sm font-body text-body-sm text-light-muted">
                    <span>
                      {formatDate(c.createdAt)} · {c.buyer}
                    </span>
                    <span className="tabular-nums shrink-0">
                      {c.ratePct}% × {formatRupiah(c.netAmount)}
                    </span>
                  </div>
                  <Badge tone={b.tone} className="self-start">
                    {b.label}
                  </Badge>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </article>
  );
}

const WD_STATUS: Record<WithdrawalRow["status"], { tone: BadgeTone; label: string }> = {
  requested: { tone: "info", label: "Diproses" },
  paid: { tone: "success", label: "Dibayar" },
  rejected: { tone: "error", label: "Ditolak" },
};

function WithdrawalHistory({ rows, payoutDay, nextPayoutDate }: { rows: WithdrawalRow[]; payoutDay: string; nextPayoutDate: string }) {
  return (
    <article className="bg-light-surface border border-light-outline rounded-lg overflow-hidden">
      <header className="px-gutter-lg py-gutter-md border-b border-light-outline bg-light-surface-card flex flex-col">
        <h2 className="font-headline text-title-md text-light-on-surface">Riwayat Penarikan</h2>
        <p className="font-body text-body-sm text-light-muted">Dicairkan admin setiap hari {payoutDay}.</p>
      </header>
      {rows.length === 0 ? (
        <p className="px-gutter-lg py-gutter-lg font-body text-body-md text-light-muted">Belum ada penarikan. Saldo Siap Cair bisa ditarik mulai {formatRupiah(PRICING.affiliate.minWithdrawIdr)}.</p>
      ) : (
        <ul className="divide-y divide-light-outline">
          {rows.map((w) => {
            const s = WD_STATUS[w.status] ?? { tone: "neutral" as BadgeTone, label: w.status };
            return (
              <li key={w.id} className="px-gutter-lg py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-xs">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span className="w-9 h-9 shrink-0 rounded-full bg-light-surface-container inline-flex items-center justify-center text-light-on-surface-container">
                    <Icon name="account_balance" className="text-[18px]" />
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="font-label text-label-lg text-light-on-surface tabular-nums">{formatRupiah(w.amount)}</span>
                    <span className="font-body text-body-sm text-light-muted truncate">
                      {w.method} {maskAccount(w.account)} · a.n. {w.accountName}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-gutter-sm sm:flex-col sm:items-end">
                  <Badge tone={s.tone}>{s.label}</Badge>
                  <span className="font-body text-body-sm text-light-muted">
                    {w.status === "paid" && w.paidAt
                      ? `Dibayar ${formatDate(w.paidAt)}`
                      : w.status === "requested"
                        ? `Diajukan ${formatDate(w.createdAt)} · cair ${formatDate(nextPayoutDate)}`
                        : `Diajukan ${formatDate(w.createdAt)}`}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}

function DashboardSkeleton() {
  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pt-gutter-lg pb-gutter-xl flex flex-col gap-gutter-lg" aria-busy="true" aria-label="Memuat">
      <div className="h-10 w-2/3 max-w-md rounded-md bg-light-surface-container animate-pulse" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-40 rounded-lg bg-light-surface-container animate-pulse" />
        ))}
      </div>
      <div className="h-24 rounded-lg bg-light-surface-container animate-pulse" />
      <div className="h-64 rounded-lg bg-light-surface-container animate-pulse" />
    </section>
  );
}

