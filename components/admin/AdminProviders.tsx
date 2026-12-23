"use client";
import { useState } from "react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button, buttonClass } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/providers/ToastProvider";
import { api, ApiError } from "@/lib/api-client";
import { cn } from "@/lib/format";
import { PageHead } from "./kit";
import { fmtAmount, refreshProviders, useProviders, type ProviderLevel, type ProviderStatus } from "./providerAlerts";

const ICON: Record<ProviderStatus["id"], string> = { gemini: "auto_awesome", fal: "movie_filter", elevenlabs: "record_voice_over" };
const LEVEL: Record<ProviderLevel, { label: string; tone: BadgeTone; icon: string }> = {
  ok: { label: "Aman", tone: "success", icon: "check_circle" },
  low: { label: "Menipis", tone: "warning", icon: "warning" },
  critical: { label: "Kritis", tone: "error", icon: "error" },
  unset: { label: "Belum diisi", tone: "neutral", icon: "help" },
};
const BAR: Record<ProviderLevel, string> = { ok: "bg-light-secondary", low: "bg-amber-500", critical: "bg-light-error", unset: "bg-light-outline" };
const date = (ms: number) => new Date(ms).toLocaleDateString("id-ID", { day: "numeric", month: "short" });

/** /admin/api — remaining balance per AI provider, top-up entry and low-balance alerts. */
export function AdminProviders() {
  const { data, error } = useProviders();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await refreshProviders({ live: true });
    setRefreshing(false);
  };

  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-lg">
      <PageHead
        title="Saldo API"
        sub={data?.mock ? "Mode mock: pemakaian simulasi ikut dihitung supaya bisa dicoba." : "Sisa saldo tiap layanan AI dan perkiraan kapan habis."}
      >
        <Button variant="outline" size="sm" icon="refresh" onClick={refresh} loading={refreshing}>
          Cek ulang
        </Button>
      </PageHead>

      {!data ? (
        <p className="font-body text-body-md text-light-muted" aria-busy={!error}>
          {error ?? "Memuat…"}
        </p>
      ) : (
        <>
          <div className="grid gap-gutter-md lg:grid-cols-3">
            {data.providers.map((p) => (
              <ProviderCard key={p.id} p={p} mock={data.mock} />
            ))}
          </div>
          <AlertSettings webhook={data.webhook} />
        </>
      )}
    </section>
  );
}

function ProviderCard({ p, mock }: { p: ProviderStatus; mock: boolean }) {
  const [editing, setEditing] = useState(false);
  const lvl = LEVEL[p.level];
  const pct = p.balance && p.remaining !== null ? Math.max(0, Math.min(100, (p.remaining / p.balance) * 100)) : 0;
  const thresholdPct = p.balance ? Math.min(100, (p.lowThreshold / p.balance) * 100) : null;
  const source =
    p.source === "live" ? "Live dari API" : mock ? "Simulasi" : !p.live ? "API key belum diisi" : p.source === "manual" ? "Dihitung dari top-up" : "Belum ada data";

  return (
    <article
      className={cn(
        "rounded-lg border bg-light-surface p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md",
        p.level === "critical" ? "border-red-300" : p.level === "low" ? "border-amber-300" : "border-light-outline",
      )}
    >
      <header className="flex items-start gap-gutter-sm">
        <span className="w-10 h-10 shrink-0 rounded-lg bg-light-surface-container text-light-on-surface inline-flex items-center justify-center">
          <Icon name={ICON[p.id]} className="text-[22px]" />
        </span>
        <div className="flex-1 min-w-0">
          <h2 className="font-headline text-title-md text-light-on-surface">{p.label}</h2>
          <p className="font-body text-body-sm text-light-muted">{p.role}</p>
        </div>
        <Badge tone={lvl.tone} icon={lvl.icon}>
          {lvl.label}
        </Badge>
      </header>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-headline text-headline-md tabular-nums text-light-on-surface">
            {p.remaining !== null ? fmtAmount(p.unit, Math.max(0, p.remaining)) : "—"}
          </span>
          <span className="font-label text-label-sm text-light-muted text-right">{source}</span>
        </div>
        {p.balance !== null ? (
          <>
            <div
              className="relative h-2 rounded-full bg-light-surface-container overflow-hidden"
              role="meter"
              aria-label={`Sisa saldo ${p.label}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(pct)}
            >
              <div className={cn("h-full rounded-full", BAR[p.level])} style={{ width: `${pct}%` }} />
              {thresholdPct !== null ? (
                <span className="absolute top-0 bottom-0 w-[2px] bg-light-surface" style={{ left: `${thresholdPct}%` }} aria-hidden="true" />
              ) : null}
            </div>
            <p className="font-body text-body-sm text-light-muted">
              {p.source === "live"
                ? `dari ${fmtAmount(p.unit, p.balance)}${p.resetsAt ? ` · reset ${date(p.resetsAt)}` : ""}`
                : `dari ${fmtAmount(p.unit, p.balance)} saat top-up ${p.setAt ? date(p.setAt) : ""}`}
              {" · peringatan di bawah "}
              {fmtAmount(p.unit, p.lowThreshold)}
            </p>
          </>
        ) : (
          <p className="font-body text-body-sm text-light-muted">Isi saldo yang tertera di halaman billing {p.label} untuk mulai menghitung.</p>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-x-gutter-md gap-y-2 font-body text-body-sm">
        <Fact label="Cukup untuk" value={p.videosLeft !== null ? `±${p.videosLeft.toLocaleString("id-ID")} video` : "—"} />
        <Fact
          label="Perkiraan habis"
          value={p.daysLeft === null ? (p.remaining === null ? "—" : "Belum dipakai") : p.daysLeft < 1 ? "< 1 hari" : p.daysLeft > 365 ? "> 1 tahun" : `±${Math.floor(p.daysLeft)} hari`}
        />
        <Fact label="Rata-rata/hari" value={fmtAmount(p.unit, p.perDay)} />
        <Fact label="30 hari" value={`${fmtAmount("usd", p.cost30dUsd)} · ${p.calls30d}×`} />
      </dl>

      {p.liveError ? (
        <p className="font-body text-body-sm text-amber-700">Saldo live gagal dibaca ({p.liveError}); memakai angka top-up.</p>
      ) : null}

      {editing ? (
        <TopUpForm p={p} onDone={() => setEditing(false)} />
      ) : (
        <div className="mt-auto flex flex-wrap gap-gutter-sm">
          {p.source !== "live" ? (
            <Button variant={p.level === "unset" || p.level === "critical" ? "dark" : "outline"} size="sm" icon="edit" onClick={() => setEditing(true)}>
              {p.level === "unset" ? "Isi Saldo" : "Perbarui Saldo"}
            </Button>
          ) : (
            <Button variant="outline" size="sm" icon="tune" onClick={() => setEditing(true)}>
              Batas Peringatan
            </Button>
          )}
          <a href={p.billingUrl} target="_blank" rel="noreferrer" className={buttonClass("ghost", "sm")}>
            Billing
            <Icon name="open_in_new" className="text-body-md" />
          </a>
        </div>
      )}
    </article>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-light-muted">{label}</dt>
      <dd className="font-label text-label-md text-light-on-surface tabular-nums">{value}</dd>
    </div>
  );
}

function TopUpForm({ p, onDone }: { p: ProviderStatus; onDone: () => void }) {
  const toast = useToast();
  const usd = p.unit === "usd";
  const live = p.source === "live";
  const [balance, setBalance] = useState(live ? String(p.balance ?? "") : "");
  const [threshold, setThreshold] = useState(String(p.lowThreshold));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const b = Number(balance.replace(",", "."));
    const t = Number(threshold.replace(",", "."));
    if (!balance.trim() || !Number.isFinite(b) || b < 0) return setError("Isi saldo dengan angka.");
    if (!Number.isFinite(t) || t < 0) return setError("Batas peringatan harus angka.");
    setSaving(true);
    setError(null);
    try {
      await api("/api/admin/providers", { method: "POST", body: { provider: p.id, balance: b, lowThreshold: t } });
      await refreshProviders();
      toast({ tone: "success", title: `Saldo ${p.label} diperbarui`, description: fmtAmount(p.unit, b) });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="mt-auto flex flex-col gap-gutter-sm rounded-lg bg-light-surface-card border border-light-outline p-gutter-md">
      {!live ? (
        <Field label={`Saldo sekarang (${usd ? "USD" : "karakter"})`} htmlFor={`bal-${p.id}`} hint="Lihat angka di halaman billing.">
          <Input id={`bal-${p.id}`} inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} placeholder={usd ? "contoh: 25" : "contoh: 100000"} autoFocus />
        </Field>
      ) : null}
      <Field label={`Peringatan jika di bawah (${usd ? "USD" : "karakter"})`} htmlFor={`thr-${p.id}`}>
        <Input id={`thr-${p.id}`} inputMode="decimal" value={threshold} onChange={(e) => setThreshold(e.target.value)} />
      </Field>
      {error ? (
        <p role="alert" className="font-body text-body-sm text-light-error">
          {error}
        </p>
      ) : null}
      <div className="flex gap-gutter-sm">
        <Button type="submit" variant="primary" size="sm" loading={saving}>
          Simpan
        </Button>
        <Button variant="ghost" size="sm" onClick={onDone}>
          Batal
        </Button>
      </div>
    </form>
  );
}

function AlertSettings({ webhook }: { webhook: boolean }) {
  const toast = useToast();
  const [sending, setSending] = useState(false);
  async function test() {
    setSending(true);
    try {
      await api("/api/admin/providers/test-alert", { method: "POST" });
      toast({ tone: "success", title: "Notifikasi tes terkirim" });
    } catch (e) {
      toast({ tone: "error", title: "Gagal mengirim", description: e instanceof ApiError ? e.message : undefined });
    } finally {
      setSending(false);
    }
  }
  return (
    <div className="rounded-lg border border-light-outline bg-light-surface p-gutter-md sm:p-gutter-lg flex flex-col sm:flex-row sm:items-center gap-gutter-md">
      <span className="w-10 h-10 shrink-0 rounded-lg bg-light-surface-container inline-flex items-center justify-center">
        <Icon name="notifications_active" className="text-[22px]" />
      </span>
      <div className="flex-1 flex flex-col gap-1">
        <h2 className="font-headline text-title-md text-light-on-surface">Notifikasi Saldo</h2>
        <p className="font-body text-body-sm text-light-muted">
          Saat saldo menipis, dashboard menampilkan banner dan titik di menu.{" "}
          {webhook ? (
            "Pesan juga dikirim ke webhook (sekali saat menipis, sekali saat kritis)."
          ) : (
            <>
              Supaya dapat pesan di Telegram/Discord/Slack, isi <code className="font-mono text-light-on-surface">ALERT_WEBHOOK_URL</code> di file{" "}
              <code className="font-mono text-light-on-surface">.env.local</code>.
            </>
          )}
        </p>
      </div>
      <Badge tone={webhook ? "success" : "neutral"} icon={webhook ? "check_circle" : "notifications_off"} className="self-start sm:self-auto">
        {webhook ? "Webhook aktif" : "Webhook belum diatur"}
      </Badge>
      {webhook ? (
        <Button variant="outline" size="sm" icon="send" onClick={test} loading={sending}>
          Kirim Tes
        </Button>
      ) : null}
    </div>
  );
}
