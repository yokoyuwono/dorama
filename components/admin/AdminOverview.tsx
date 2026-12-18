"use client";
import Link from "next/link";
import { useState } from "react";
import type { Overview } from "@/lib/admin/stats";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { SegmentedToggle } from "@/components/ui/SegmentedToggle";
import { FIRST_ORDER, PRICING } from "@/lib/pricing";
import { cn, formatRupiah } from "@/lib/format";
import { LoadState, PageHead, StatTile, useAdminData } from "./kit";

type Period = "1" | "7" | "30" | "90";
const PERIODS: Array<{ value: Period; label: string }> = [
  { value: "1", label: "Hari ini" },
  { value: "7", label: "7 Hari" },
  { value: "30", label: "30 Hari" },
  { value: "90", label: "90 Hari" },
];

/** /admin — Ringkasan: revenue, estimated profit, funnel, first-order offer, renders, liabilities. */
export function AdminOverview() {
  const [period, setPeriod] = useState<Period>("7");
  const { data, error, loading, reload } = useAdminData<Overview>(`/api/admin/overview?days=${period}`);
  const r = data?.revenue;

  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pt-gutter-lg pb-section flex flex-col gap-gutter-lg">
      <PageHead title="Ringkasan" sub="Angka biaya AI dan laba adalah estimasi dari harga per render di config.">
        <SegmentedToggle options={PERIODS} value={period} onChange={setPeriod} ariaLabel="Periode" />
      </PageHead>

      {!data ? <LoadState loading={loading} error={error} onRetry={reload} /> : null}

      {data && r ? (
        <div className={cn("flex flex-col gap-gutter-lg transition-opacity", loading && "opacity-60")}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <StatTile
              tone="dark"
              icon="payments"
              label="Omzet bersih"
              value={formatRupiah(r.net)}
              sub={period === "1" ? `${r.orders} order lunas` : `Hari ini ${formatRupiah(r.todayNet)} · ${r.todayOrders} order`}
            />
            <StatTile icon="savings" label="Laba kotor (est.)" value={formatRupiah(r.grossProfit)} sub={r.net ? `Margin ${Math.round((r.grossProfit / r.net) * 100)}%` : "Belum ada omzet"} />
            <StatTile icon="shopping_bag" label="Order lunas" value={r.orders} sub={`${r.buyers} pembeli · ${r.newBuyers} baru`} />
            <StatTile
              icon="conversion_path"
              label="Preview → bayar"
              value={`${data.funnel.conversionPct}%`}
              sub={`${data.funnel.previews} preview · ${data.funnel.paidPreviews} dibayar`}
            />
          </div>

          {data.days > 1 ? <RevenueChart daily={data.daily} /> : null}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
            <Card className="p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-headline text-title-lg text-light-on-surface">Rincian Laba</h2>
              <dl className="flex flex-col font-body text-body-md">
                <Line k="Omzet kotor" v={r.gross} />
                <Line k="Diskon promo/referral" v={-r.discount} />
                <Line k="Omzet bersih" v={r.net} strong />
                <Line k={`Fee QRIS ${PRICING.paymentFeePct}%`} v={-r.paymentFee} />
                <Line k="Komisi affiliate" v={-r.commission} />
                <Line k="Biaya AI (estimasi)" v={-r.aiCost} />
                <Line k="Laba kotor" v={r.grossProfit} strong />
              </dl>
              <p className="font-body text-body-sm text-light-muted">Belum termasuk server, gaji, dan pajak.</p>
            </Card>

            <Card className="p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-headline text-title-lg text-light-on-surface">Per Paket</h2>
              {data.packages.length ? (
                <table className="w-full font-body text-body-md">
                  <thead className="text-light-muted font-label text-label-sm text-left">
                    <tr>
                      <th className="py-1.5 font-medium">Paket</th>
                      <th className="py-1.5 font-medium text-right">Order</th>
                      <th className="py-1.5 font-medium text-right">Omzet</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline">
                    {data.packages.map((p) => (
                      <tr key={p.code}>
                        <td className="py-2 text-light-on-surface">{p.name}</td>
                        <td className="py-2 text-right tabular-nums">{p.orders}</td>
                        <td className="py-2 text-right tabular-nums">{formatRupiah(p.net)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="font-body text-body-md text-light-muted">Belum ada penjualan di periode ini.</p>
              )}
              {r.pending || r.expired ? (
                <p className="font-body text-body-sm text-light-muted">
                  {r.pending} QRIS menunggu bayar · {r.expired} kedaluwarsa
                </p>
              ) : null}
            </Card>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
            <Card className="p-gutter-lg flex flex-col gap-gutter-sm">
              <h2 className="inline-flex items-center gap-1.5 font-headline text-title-md text-light-on-surface">
                <Icon name="bolt" className="text-body-lg" />
                Promo {FIRST_ORDER.name}
              </h2>
              <Fact k="Terjual (periode ini)" v={data.firstOrder.sold} />
              <Fact k="Pembeli promo (semua)" v={data.firstOrder.buyersAllTime} />
              <Fact
                k="Lanjut beli paket lain"
                v={
                  data.firstOrder.buyersAllTime
                    ? `${data.firstOrder.repeatAllTime} (${Math.round((data.firstOrder.repeatAllTime / data.firstOrder.buyersAllTime) * 100)}%)`
                    : "—"
                }
              />
            </Card>
            <Card className="p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h2 className="inline-flex items-center gap-1.5 font-headline text-title-md text-light-on-surface">
                  <Icon name="movie" className="text-body-lg" />
                  Render
                </h2>
                <Link href="/admin/render" className="font-label text-label-sm text-light-muted hover:text-light-on-surface underline underline-offset-2">
                  Lihat
                </Link>
              </div>
              <Fact k="Selesai / gagal" v={`${data.renders.done} / ${data.renders.failed}`} />
              <Fact k="Kredit di-refund" v={data.renders.refundedCredits} />
              <Fact k="Antrean sekarang" v={`${data.renders.queued} antre · ${data.renders.processing} diproses`} />
            </Card>
            <Card className="p-gutter-lg flex flex-col gap-gutter-sm">
              <h2 className="inline-flex items-center gap-1.5 font-headline text-title-md text-light-on-surface">
                <Icon name="account_balance" className="text-body-lg" />
                Kewajiban
              </h2>
              <Fact k="Kredit beredar" v={`${data.liabilities.creditsOutstanding} (≈ ${formatRupiah(data.liabilities.creditsValueIdr, { compact: true })})`} />
              <Fact k="Komisi belum cair" v={formatRupiah(data.liabilities.pendingPayout)} />
              <p className="font-body text-body-sm text-light-muted">Kredit beredar = saldo semua pengguna yang belum dipakai.</p>
            </Card>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function Line({ k, v, strong }: { k: string; v: number; strong?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between gap-gutter-md py-1.5", strong && "border-t border-light-outline font-label text-light-on-surface")}>
      <dt className={strong ? "" : "text-light-muted"}>{k}</dt>
      <dd className={cn("tabular-nums", v < 0 && "text-light-muted")}>{v < 0 ? `− ${formatRupiah(-v)}` : formatRupiah(v)}</dd>
    </div>
  );
}

function Fact({ k, v }: { k: string; v: string | number }) {
  return (
    <div className="flex items-center justify-between gap-gutter-md font-body text-body-sm">
      <span className="text-light-muted">{k}</span>
      <span className="font-label text-label-md text-light-on-surface tabular-nums text-right">{v}</span>
    </div>
  );
}

/** Net revenue per WIB day: one series, thin bars anchored to the baseline, hover/focus tooltip, table view. */
function RevenueChart({ daily }: { daily: Overview["daily"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const max = Math.max(...daily.map((d) => d.net), 0);
  const top = niceMax(max);
  const ticks = [top, top / 2, 0];
  const label = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short" });
  const every = daily.length <= 7 ? 1 : Math.ceil(daily.length / 6);
  /** Axis tick: day number only; the month shows on the first tick and where the month changes. */
  const tick = (iso: string, i: number) => {
    const d = new Date(`${iso}T00:00:00`);
    return i === 0 || d.getDate() <= every ? label(iso) : String(d.getDate());
  };
  const h = hover !== null ? daily[hover] : null;

  return (
    <Card className="p-gutter-lg flex flex-col gap-gutter-md">
      <div className="flex items-center justify-between gap-gutter-sm">
        <h2 className="font-headline text-title-lg text-light-on-surface">Omzet Bersih per Hari</h2>
        <button
          type="button"
          onClick={() => setAsTable((v) => !v)}
          className="inline-flex items-center gap-1 font-label text-label-sm text-light-muted hover:text-light-on-surface"
          aria-pressed={asTable}
        >
          <Icon name={asTable ? "bar_chart" : "table_rows"} className="text-body-lg" />
          {asTable ? "Lihat grafik" : "Lihat tabel"}
        </button>
      </div>

      {asTable ? (
        <div className="max-h-[320px] overflow-y-auto">
          <table className="w-full font-body text-body-sm">
            <thead className="text-light-muted font-label text-label-sm text-left sticky top-0 bg-light-surface">
              <tr>
                <th className="py-1.5 font-medium">Tanggal</th>
                <th className="py-1.5 font-medium text-right">Order</th>
                <th className="py-1.5 font-medium text-right">Omzet bersih</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline">
              {[...daily].reverse().map((d) => (
                <tr key={d.date}>
                  <td className="py-1.5">{label(d.date)}</td>
                  <td className="py-1.5 text-right tabular-nums">{d.orders}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatRupiah(d.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex gap-gutter-sm">
          {/* y axis */}
          <div className="relative w-14 shrink-0 h-[220px] font-body text-[11px] text-light-muted tabular-nums" aria-hidden="true">
            {ticks.map((t, i) => (
              <span key={i} className="absolute right-0 -translate-y-1/2" style={{ top: `${(i / (ticks.length - 1)) * 100}%` }}>
                {t ? formatRupiah(t, { compact: true }) : "0"}
              </span>
            ))}
          </div>
          <div className="relative flex-1 min-w-0">
            {/* grid */}
            <div className="absolute inset-x-0 top-0 h-[220px] flex flex-col justify-between pointer-events-none" aria-hidden="true">
              {ticks.map((_, i) => (
                <span key={i} className={cn("block h-px", i === ticks.length - 1 ? "bg-light-outline-strong" : "bg-light-outline")} />
              ))}
            </div>
            {/* bars */}
            <div className="relative h-[220px] flex items-end gap-[2px]" onMouseLeave={() => setHover(null)} role="list" aria-label="Omzet bersih per hari">
              {daily.map((d, i) => (
                <button
                  key={d.date}
                  type="button"
                  role="listitem"
                  aria-label={`${label(d.date)}: ${formatRupiah(d.net)}, ${d.orders} order`}
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  className="group relative flex-1 h-full flex items-end justify-center focus-visible:outline-none"
                >
                  <span
                    className={cn(
                      "block w-full max-w-[28px] rounded-t-[4px] transition-colors",
                      hover === i ? "bg-lime-hover" : "bg-light-secondary",
                      d.net === 0 && "bg-transparent",
                      "group-focus-visible:ring-2 group-focus-visible:ring-lime-hover",
                    )}
                    style={{ height: top ? `${(d.net / top) * 100}%` : 0 }}
                  />
                </button>
              ))}
            </div>
            {/* x labels */}
            <div className="flex gap-[2px] mt-1.5 font-body text-[11px] text-light-muted" aria-hidden="true">
              {daily.map((d, i) => (
                <span key={d.date} className="flex-1 text-center whitespace-nowrap overflow-visible">
                  {i % every === 0 ? tick(d.date, i) : ""}
                </span>
              ))}
            </div>
            {h && hover !== null ? (
              <div
                className={cn(
                  "absolute -top-2 z-10 -translate-y-full rounded-md bg-light-secondary text-light-on-secondary px-3 py-2 shadow-lg pointer-events-none whitespace-nowrap",
                  hover < daily.length / 4 ? "-translate-x-4" : hover >= (daily.length * 3) / 4 ? "-translate-x-[calc(100%-1rem)]" : "-translate-x-1/2",
                )}
                style={{ left: `${((hover + 0.5) / daily.length) * 100}%` }}
                role="status"
              >
                <div className="font-label text-label-sm text-light-surface-container">{label(h.date)}</div>
                <div className="font-headline text-title-md tabular-nums">{formatRupiah(h.net)}</div>
                <div className="font-body text-body-sm text-light-surface-container">{h.orders} order</div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </Card>
  );
}

/** Round the axis top up to 1, 2 or 5 × 10^n so the gridline labels stay readable. */
function niceMax(n: number) {
  if (n <= 0) return 0;
  const p = 10 ** Math.floor(Math.log10(n));
  const m = n / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}
