"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api-client";
import { useToast } from "@/components/providers/ToastProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { cn, formatDate, formatRupiah, timeAgo } from "@/lib/format";
import { DataTable, JobStatus, LoadState, PageHead, Pager, TrxStatus, td, useAdminData } from "./kit";

type Row = {
  id: string;
  email: string | null;
  whatsapp: string | null;
  name: string | null;
  role: string;
  credits: number;
  createdAt: number;
  referredBy: string | null;
  orders: number;
  spent: number;
  renders: number;
  lastActivity: number | null;
};

type Detail = {
  user: { id: string; email: string | null; whatsapp: string | null; name: string | null; role: string; credits: number; createdAt: string; referredBy: string | null };
  subscription: { planCode: string; monthlyCredits: number; status: string; currentPeriodEnd: string; expiresAt: string } | null;
  transactions: Array<{ orderId: string; packageName: string; net: number; credits: number; status: string; createdAt: string }>;
  ledger: Array<{ id: string; amount: number; reason: string; referenceId: string | null; balanceAfter: number | null; createdAt: string }>;
  jobs: Array<{ id: string; jobType: string; actionCode: string | null; status: string; creditsCharged: number; errorMessage: string | null; createdAt: string }>;
};

const REASON: Record<string, string> = {
  topup_qris: "Top up QRIS",
  subscription_monthly: "Kredit langganan",
  subscription_expire: "Kredit langganan hangus",
  render_video: "Render video",
  render_image: "Render foto",
  system_refund: "Refund otomatis",
  admin_grant: "Tambah oleh admin",
  admin_deduct: "Koreksi oleh admin",
};

/** /admin/pengguna — find a buyer, see their history and adjust credits by hand. */
export function AdminUsers() {
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(qInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [qInput]);

  const qs = new URLSearchParams({ page: String(page) });
  if (q) qs.set("q", q);
  const { data, error, loading, reload } = useAdminData<{ rows: Row[]; total: number; page: number; limit: number }>(`/api/admin/users?${qs}`);

  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pt-gutter-lg pb-section flex flex-col gap-gutter-lg">
      <PageHead title="Pengguna" sub="Klik pengguna untuk melihat riwayat dan mengatur kredit." />
      <Input type="search" placeholder="Cari WhatsApp, email, atau nama" value={qInput} onChange={(e) => setQInput(e.target.value)} aria-label="Cari pengguna" />

      {!data ? <LoadState loading={loading} error={error} onRetry={reload} /> : null}
      {data ? (
        <div className={cn("flex flex-col gap-gutter-md", loading && "opacity-60")}>
          <DataTable head={["Pengguna", "Saldo", "Order", "Total belanja", "Render", "Aktivitas", "Daftar"]}>
            {data.rows.length ? (
              data.rows.map((r) => (
                <tr key={r.id} className="hover:bg-light-surface-card cursor-pointer" onClick={() => setOpenId(r.id)}>
                  <td className={td}>
                    <button type="button" onClick={() => setOpenId(r.id)} className="text-left font-label text-label-md underline-offset-2 hover:underline break-all">
                      {r.whatsapp ?? r.email ?? r.id.slice(0, 8)}
                    </button>
                    <div className="flex flex-wrap items-center gap-1 text-light-muted">
                      {r.name ? <span>{r.name}</span> : null}
                      {r.role === "admin" ? <Badge tone="dark">Admin</Badge> : null}
                      {r.referredBy ? <span>via {r.referredBy}</span> : null}
                    </div>
                  </td>
                  <td className={cn(td, "tabular-nums")}>{r.credits}</td>
                  <td className={cn(td, "tabular-nums")}>{r.orders}</td>
                  <td className={cn(td, "tabular-nums whitespace-nowrap")}>{formatRupiah(r.spent)}</td>
                  <td className={cn(td, "tabular-nums")}>{r.renders}</td>
                  <td className={cn(td, "text-light-muted whitespace-nowrap")}>{r.lastActivity ? timeAgo(r.lastActivity) : "—"}</td>
                  <td className={cn(td, "text-light-muted whitespace-nowrap")}>{formatDate(r.createdAt)}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className={cn(td, "text-center text-light-muted py-gutter-xl")}>
                  Tidak ada pengguna yang cocok.
                </td>
              </tr>
            )}
          </DataTable>
          <Pager page={data.page} limit={data.limit} total={data.total} onPage={setPage} />
        </div>
      ) : null}

      <Modal open={!!openId} onClose={() => setOpenId(null)} size="xl" title="Detail Pengguna">
        {openId ? <UserDetail id={openId} onChanged={reload} /> : null}
      </Modal>
    </section>
  );
}

function UserDetail({ id, onChanged }: { id: string; onChanged: () => void }) {
  const toast = useToast();
  const { data, error, loading, reload } = useAdminData<Detail>(`/api/admin/users/${id}`);
  const [mode, setMode] = useState<"add" | "deduct">("add");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = Math.round(Number(amount));
    if (!n || n < 1) return setFormError("Isi jumlah kredit (angka ≥ 1).");
    if (note.trim().length < 3) return setFormError("Tulis alasan singkat (min. 3 huruf).");
    setSaving(true);
    setFormError(null);
    try {
      const r = await api<{ credits: number }>(`/api/admin/users/${id}/credits`, { body: { amount: mode === "add" ? n : -n, note: note.trim() } });
      toast({ tone: "success", title: mode === "add" ? `+${n} kredit ditambahkan` : `−${n} kredit dikurangi`, description: `Saldo sekarang ${r.credits} kredit.` });
      setAmount("");
      setNote("");
      await reload();
      onChanged();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Gagal menyimpan.");
    } finally {
      setSaving(false);
    }
  }

  if (!data) return <LoadState loading={loading} error={error} onRetry={reload} />;
  const u = data.user;

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="font-headline text-title-lg text-light-on-surface break-all">{u.whatsapp ?? u.email}</span>
          <span className="font-body text-body-sm text-light-muted">
            {[u.name, u.whatsapp && u.email ? u.email : null, `daftar ${formatDate(u.createdAt)}`, u.referredBy ? `referral ${u.referredBy}` : null].filter(Boolean).join(" · ")}
          </span>
          {data.subscription ? (
            <span className="font-body text-body-sm text-light-on-surface">
              Langganan {data.subscription.planCode} ({data.subscription.monthlyCredits} kredit/bln) · {data.subscription.status === "active" ? `aktif s/d ${formatDate(data.subscription.expiresAt)}` : data.subscription.status}
            </span>
          ) : null}
        </div>
        <div className="flex flex-col items-end">
          <span className="font-label text-label-sm text-light-muted">Saldo</span>
          <span className="font-headline text-headline-md text-light-on-surface tabular-nums">{u.credits} kredit</span>
        </div>
      </div>

      <Card tone="muted" className="p-gutter-md">
        <form onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-[auto_120px_1fr_auto] items-end gap-gutter-sm">
          <Field label="Atur kredit">
            <div className="inline-flex rounded-full border border-light-outline bg-light-surface p-1">
              {(["add", "deduct"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                  className={cn("px-3 py-1 rounded-full font-label text-label-sm", mode === m ? "bg-light-secondary text-light-on-secondary" : "text-light-muted")}
                >
                  {m === "add" ? "Tambah" : "Kurangi"}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Jumlah" htmlFor="adj-amount">
            <Input id="adj-amount" type="number" min={1} max={10000} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="10" />
          </Field>
          <Field label="Alasan (masuk riwayat)" htmlFor="adj-note">
            <Input id="adj-note" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder="contoh: kompensasi render lambat" />
          </Field>
          <Button type="submit" loading={saving} variant={mode === "add" ? "primary" : "danger"}>
            Simpan
          </Button>
        </form>
        {formError ? (
          <p role="alert" className="mt-gutter-sm font-body text-body-sm text-light-error">
            {formError}
          </p>
        ) : null}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
        <div className="flex flex-col gap-gutter-sm">
          <h3 className="font-headline text-title-md text-light-on-surface">Riwayat Kredit</h3>
          <ul className="flex flex-col divide-y divide-light-outline rounded-md border border-light-outline max-h-[320px] overflow-y-auto">
            {data.ledger.length ? (
              data.ledger.map((l) => (
                <li key={l.id} className="px-gutter-md py-2 flex items-start justify-between gap-gutter-sm font-body text-body-sm">
                  <span className="min-w-0">
                    <span className="text-light-on-surface">{REASON[l.reason] ?? l.reason}</span>
                    {l.reason.startsWith("admin_") && l.referenceId ? <span className="block text-light-muted break-words">{l.referenceId.replace(/^admin:/, "")}</span> : null}
                    <span className="block text-light-muted">{formatDate(l.createdAt, true)}</span>
                  </span>
                  <span className="text-right tabular-nums shrink-0">
                    <span className={cn("font-label", l.amount > 0 ? "text-emerald-deep" : "text-light-on-surface")}>
                      {l.amount > 0 ? "+" : ""}
                      {l.amount}
                    </span>
                    {l.balanceAfter !== null ? <span className="block text-light-muted">saldo {l.balanceAfter}</span> : null}
                  </span>
                </li>
              ))
            ) : (
              <li className="px-gutter-md py-3 text-light-muted font-body text-body-sm">Belum ada.</li>
            )}
          </ul>
        </div>
        <div className="flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-sm">
            <h3 className="font-headline text-title-md text-light-on-surface">Transaksi</h3>
            <ul className="flex flex-col divide-y divide-light-outline rounded-md border border-light-outline max-h-[180px] overflow-y-auto">
              {data.transactions.length ? (
                data.transactions.map((t) => (
                  <li key={t.orderId} className="px-gutter-md py-2 flex items-center justify-between gap-gutter-sm font-body text-body-sm">
                    <span className="min-w-0">
                      <span className="text-light-on-surface">{t.packageName}</span>
                      <span className="block text-light-muted">
                        {t.orderId} · {formatDate(t.createdAt)}
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-0.5 shrink-0">
                      <span className="tabular-nums">{formatRupiah(t.net)}</span>
                      <TrxStatus status={t.status} />
                    </span>
                  </li>
                ))
              ) : (
                <li className="px-gutter-md py-3 text-light-muted font-body text-body-sm">Belum pernah beli.</li>
              )}
            </ul>
          </div>
          <div className="flex flex-col gap-gutter-sm">
            <h3 className="font-headline text-title-md text-light-on-surface">Render Terakhir</h3>
            <ul className="flex flex-col divide-y divide-light-outline rounded-md border border-light-outline max-h-[180px] overflow-y-auto">
              {data.jobs.length ? (
                data.jobs.map((j) => (
                  <li key={j.id} className="px-gutter-md py-2 flex items-center justify-between gap-gutter-sm font-body text-body-sm">
                    <span className="min-w-0">
                      {j.jobType === "free_preview" ? (
                        <span>Preview gratis</span>
                      ) : (
                        <Link href={`/project/${j.id}`} className="underline underline-offset-2">
                          {j.actionCode ?? j.jobType}
                        </Link>
                      )}
                      <span className="block text-light-muted">{formatDate(j.createdAt, true)}</span>
                    </span>
                    <JobStatus status={j.status} />
                  </li>
                ))
              ) : (
                <li className="px-gutter-md py-3 text-light-muted font-body text-body-sm">Belum ada.</li>
              )}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
