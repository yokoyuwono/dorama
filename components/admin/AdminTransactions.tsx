"use client";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { FIRST_ORDER, PRICING } from "@/lib/pricing";
import { cn, formatDate, formatRupiah } from "@/lib/format";
import { DataTable, LoadState, PageHead, Pager, TrxStatus, td, useAdminData } from "./kit";

type Row = {
  id: string;
  orderId: string;
  packageCode: string;
  packageName: string;
  billingType: string;
  gross: number;
  discount: number;
  net: number;
  credits: number;
  promoCode: string | null;
  affiliateCode: string | null;
  status: string;
  createdAt: number;
  settledAt: number | null;
  userId: string;
  contact: string | null;
};

const PACKAGES = [FIRST_ORDER, ...PRICING.retailPackages, ...PRICING.annualPlans].map((p) => ({ code: p.code, name: p.name }));

/** /admin/transaksi — every QRIS order with filters and search. */
export function AdminTransactions() {
  const [status, setStatus] = useState("");
  const [pkg, setPkg] = useState("");
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  // Debounce the search box.
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(qInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [qInput]);

  const qs = new URLSearchParams({ page: String(page) });
  if (status) qs.set("status", status);
  if (pkg) qs.set("package", pkg);
  if (q) qs.set("q", q);
  const { data, error, loading, reload } = useAdminData<{ rows: Row[]; total: number; page: number; limit: number }>(`/api/admin/transactions?${qs}`);

  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pt-gutter-lg pb-section flex flex-col gap-gutter-lg">
      <PageHead title="Transaksi" sub="Semua order QRIS, terbaru di atas." />

      <Card tone="muted" className="p-gutter-md grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-gutter-sm">
        <Input type="search" placeholder="Cari Order ID, WhatsApp/email, kode promo/affiliate" value={qInput} onChange={(e) => setQInput(e.target.value)} aria-label="Cari transaksi" />
        <Select value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} aria-label="Status">
          <option value="">Semua status</option>
          <option value="settlement">Lunas</option>
          <option value="pending">Menunggu</option>
          <option value="expire">Kedaluwarsa</option>
          <option value="failed">Gagal</option>
        </Select>
        <Select value={pkg} onChange={(e) => (setPkg(e.target.value), setPage(1))} aria-label="Paket">
          <option value="">Semua paket</option>
          {PACKAGES.map((p) => (
            <option key={p.code} value={p.code}>
              {p.name}
            </option>
          ))}
        </Select>
      </Card>

      {!data ? <LoadState loading={loading} error={error} onRetry={reload} /> : null}
      {data ? (
        <div className={cn("flex flex-col gap-gutter-md", loading && "opacity-60")}>
          <DataTable head={["Order", "Pembeli", "Paket", "Bayar", "Promo / Affiliate", "Status", "Waktu"]} minWidth={900}>
            {data.rows.length ? (
              data.rows.map((r) => (
                <tr key={r.id}>
                  <td className={td}>
                    <span className="font-label text-label-md whitespace-nowrap select-all">{r.orderId}</span>
                  </td>
                  <td className={cn(td, "break-all")}>{r.contact ?? "—"}</td>
                  <td className={td}>
                    {r.packageName}
                    <div className="text-light-muted">{r.credits} kredit{r.billingType === "annual" ? "/bln" : ""}</div>
                  </td>
                  <td className={cn(td, "tabular-nums whitespace-nowrap")}>
                    {formatRupiah(r.net)}
                    {r.discount ? <div className="text-light-muted">diskon {formatRupiah(r.discount)}</div> : null}
                  </td>
                  <td className={td}>{[r.promoCode, r.affiliateCode && r.affiliateCode !== r.promoCode ? `aff ${r.affiliateCode}` : null].filter(Boolean).join(" · ") || "—"}</td>
                  <td className={td}>
                    <TrxStatus status={r.status} />
                  </td>
                  <td className={cn(td, "whitespace-nowrap text-light-muted")}>
                    {formatDate(r.createdAt, true)}
                    {r.settledAt ? <div>lunas {formatDate(r.settledAt, true)}</div> : null}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className={cn(td, "text-center text-light-muted py-gutter-xl")}>
                  Tidak ada transaksi yang cocok.
                </td>
              </tr>
            )}
          </DataTable>
          <Pager page={data.page} limit={data.limit} total={data.total} onPage={setPage} />
        </div>
      ) : null}
    </section>
  );
}
