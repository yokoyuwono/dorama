"use client";
/**
 * "Cek Saldo Kredit & Riwayat" modal (Stitch: modal_cek_saldo_kredit).
 * Logged out: contact → OTP 4 digit (signs in via /api/auth/otp/verify) → balance + history.
 * Logged in: straight to balance + history (GET /api/me?include=ledger).
 * The inner flow only mounts while open, so it resets every time the modal is reopened.
 */
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import { Spinner } from "@/components/ui/Spinner";
import { useSession, type SessionUser } from "@/components/providers/SessionProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { OtpStep } from "@/components/auth/OtpStep";
import { useOtpFlow } from "@/components/auth/useOtpFlow";
import { api, ApiError } from "@/lib/api-client";
import { cn, formatDate, maskContact } from "@/lib/format";
import { getAction, getPackage } from "@/lib/pricing";

export function CreditCheckModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Cek Saldo Kredit & Riwayat" size="md">
      <CreditCheckFlow onClose={onClose} />
    </Modal>
  );
}

function CreditCheckFlow({ onClose }: { onClose: () => void }) {
  const { user, loading, setUser, refresh, mockMode } = useSession();
  const toast = useToast();
  const flow = useOtpFlow();

  if (loading) {
    return (
      <div className="flex justify-center py-gutter-xl text-light-muted" aria-busy="true">
        <Spinner className="text-[28px]" />
      </div>
    );
  }

  if (user) return <CreditResult user={user} onClose={onClose} />;

  const onVerify = async (code: string) => {
    const u = await flow.verify(code);
    if (!u) return;
    setUser(u);
    void refresh();
    toast({ tone: "success", title: "Terverifikasi", description: "Kamu sekarang masuk ke akun KilatAds." });
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      <span className="self-start inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-lime-soft text-light-on-primary-container font-label text-label-sm">
        <Icon name="bolt" className="text-[14px]" />
        Verifikasi Cepat via OTP Email / WA
      </span>

      <Stepper step={flow.sent ? 2 : 1} />

      {flow.sent ? (
        <OtpStep flow={flow} onSubmit={onVerify} submitLabel="Verifikasi & Lihat Saldo" />
      ) : (
        <div className="flex flex-col gap-gutter-xs">
          <form
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void flow.request();
            }}
          >
            <label htmlFor="credits-identity-input" className="sr-only">
              Email atau Nomor WhatsApp
            </label>
            <input
              id="credits-identity-input"
              type="text"
              inputMode="email"
              autoComplete="username"
              value={flow.contact}
              onChange={(e) => flow.setContact(e.target.value)}
              placeholder="nama@toko.id atau 0812-3456-7890"
              aria-invalid={!!flow.error || undefined}
              className="flex-1 rounded-full border border-light-outline bg-light-surface-card px-gutter-md py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-muted focus:outline-none focus:border-light-secondary focus:bg-light-surface aria-[invalid=true]:border-light-error"
            />
            <Button type="submit" variant="dark" loading={flow.requesting} className="shrink-0 py-2.5">
              Kirim Kode
            </Button>
          </form>
          {flow.error ? (
            <p role="alert" className="inline-flex items-center gap-1 px-2 font-body text-body-sm text-light-error">
              <Icon name="error" className="text-[15px]" />
              {flow.error}
            </p>
          ) : (
            <p className="font-body text-body-sm text-light-muted px-2">
              Kode OTP 4 digit dikirim via WhatsApp / email sebelum riwayat lengkap ditampilkan. Pakai kontak yang sama dengan saat checkout QRIS.
            </p>
          )}
          {mockMode ? (
            <p className="px-2 font-body text-body-sm text-light-muted">
              Mode mock: coba{" "}
              <button
                type="button"
                className="underline underline-offset-2 text-light-on-surface"
                onClick={() => {
                  flow.setContact("demo@kilatads.local");
                  void flow.request("demo@kilatads.local");
                }}
              >
                demo@kilatads.local
              </button>
            </p>
          ) : null}
        </div>
      )}

      <div className="rounded-lg border border-dashed border-light-outline p-gutter-md flex items-center gap-gutter-sm text-light-muted">
        <Icon name="lock" className="text-[20px]" />
        <p className="font-body text-body-sm">Saldo & riwayat tampil setelah verifikasi OTP.</p>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm">
        <ButtonLink href="/pricing" onClick={onClose} size="lg" icon="qr_code_2" className="flex-1">
          Top Up Kredit via QRIS
        </ButtonLink>
        <ButtonLink href="/masuk" onClick={onClose} variant="outline" size="lg">
          Masuk ke Akun
        </ButtonLink>
      </div>
    </div>
  );
}

function Stepper({ step }: { step: 1 | 2 | 3 }) {
  const steps = ["Kontak", "Kode OTP", "Saldo"];
  return (
    <ol className="flex items-center gap-gutter-xs" aria-label="Langkah verifikasi">
      {steps.map((s, i) => {
        const n = i + 1;
        const done = n < step;
        const active = n === step;
        return (
          <li key={s} className="flex items-center gap-gutter-xs flex-1 last:flex-none" aria-current={active ? "step" : undefined}>
            <span
              className={cn(
                "w-6 h-6 shrink-0 rounded-full inline-flex items-center justify-center font-label text-label-sm",
                done && "bg-light-primary text-light-on-primary",
                active && "bg-light-secondary text-light-on-secondary",
                !done && !active && "bg-light-surface-container text-light-muted",
              )}
            >
              {done ? <Icon name="check" className="text-[14px]" /> : n}
            </span>
            <span className={cn("font-label text-label-sm whitespace-nowrap", active ? "text-light-on-surface" : "text-light-muted")}>{s}</span>
            {n < steps.length ? <span className="flex-1 h-px bg-light-outline min-w-3" /> : null}
          </li>
        );
      })}
    </ol>
  );
}

type LedgerRow = {
  id: string;
  amount: number;
  reason: string;
  referenceId: string | null;
  balanceAfter: number | null;
  createdAt: string;
};
type Subscription = {
  planCode: string;
  monthlyCredits: number;
  status: string;
  currentPeriodEnd: string;
  expiresAt: string;
} | null;

const REASON_LABEL: Record<string, { label: string; icon: string }> = {
  topup_qris: { label: "Top Up QRIS", icon: "qr_code_2" },
  subscription_monthly: { label: "Kredit Langganan Bulanan", icon: "event_repeat" },
  subscription_expire: { label: "Sisa Kredit Langganan Hangus", icon: "event_busy" },
  render_video: { label: "Render Video", icon: "movie" },
  render_image: { label: "Foto Iklan", icon: "image" },
  system_refund: { label: "Refund Otomatis", icon: "undo" },
  admin_grant: { label: "Bonus Admin", icon: "redeem" },
  admin_deduct: { label: "Koreksi Admin", icon: "edit_note" },
};

function CreditResult({ user, onClose }: { user: SessionUser; onClose: () => void }) {
  const [data, setData] = useState<{ ledger: LedgerRow[]; subscription: Subscription; credits: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    api<{ user: SessionUser | null; subscription: Subscription; ledger?: LedgerRow[] }>("/api/me?include=ledger&ledgerLimit=200")
      .then((r) => {
        if (!alive) return;
        setError(null);
        setData({ ledger: r.ledger ?? [], subscription: r.subscription, credits: r.user?.credits ?? user.credits });
      })
      .catch((e) => alive && setError(e instanceof ApiError ? e.message : "Gagal memuat riwayat kredit."));
    return () => {
      alive = false;
    };
  }, [reloadKey, user.credits]);

  const credits = data?.credits ?? user.credits;
  const hemat5 = getAction("video_hemat_5");
  const pro10 = getAction("video_pro_10");
  const img = getAction("image_ad");
  const sub = data?.subscription && data.subscription.status === "active" ? data.subscription : null;
  const subPkg = sub ? getPackage(sub.planCode) : null;

  return (
    <div className="flex flex-col gap-gutter-lg">
      <Stepper step={3} />

      <div className="bg-light-surface-card border border-light-outline rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-start justify-between gap-gutter-md pb-gutter-md border-b border-light-outline">
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="font-label text-label-sm text-light-muted">Sisa Kredit Aktif · {maskContact(user.email || user.whatsapp || "")}</span>
            <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">{credits} Kredit</span>
            <span className="font-body text-body-sm text-light-muted">
              {credits <= 0
                ? "Saldo habis — top up untuk render video tanpa watermark."
                : `Cukup untuk ± ${hemat5 ? Math.floor(credits / hemat5.credits) : 0} ${hemat5?.label ?? "Video Hemat"}, ${pro10 ? Math.floor(credits / pro10.credits) : 0} ${pro10?.label ?? "Video Pro"}, atau ${img ? Math.floor(credits / img.credits) : 0} Foto Iklan.`}
            </span>
          </div>
          <Badge tone={credits > 0 ? "lime" : "warning"} className="shrink-0">
            {credits > 0 ? "Eceran Aktif Selamanya" : "Saldo Habis"}
          </Badge>
        </div>

        {sub ? (
          <div className="flex items-center gap-gutter-sm rounded-md bg-light-surface border border-light-outline p-gutter-sm">
            <Icon name="workspace_premium" className="text-[20px] text-light-on-primary-container" />
            <div className="flex flex-col">
              <span className="font-label text-label-md text-light-on-surface">
                Langganan {subPkg?.name ?? sub.planCode} · {sub.monthlyCredits} kredit/bln
              </span>
              <span className="font-body text-body-sm text-light-muted">
                Kredit berikutnya {formatDate(sub.currentPeriodEnd)} · berlaku s/d {formatDate(sub.expiresAt)}
              </span>
            </div>
          </div>
        ) : null}

        <div className="flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm text-light-on-surface">Riwayat Kredit</span>
            {data?.ledger.length ? <span className="font-body text-body-sm text-light-muted">{data.ledger.length} transaksi terakhir</span> : null}
          </div>
          {error ? (
            <div className="flex items-center justify-between gap-gutter-sm py-2">
              <span className="font-body text-body-sm text-light-error">{error}</span>
              <Button size="sm" variant="outline" icon="refresh" onClick={() => setReloadKey((k) => k + 1)}>
                Coba lagi
              </Button>
            </div>
          ) : !data ? (
            <div className="flex flex-col gap-2" aria-busy="true" aria-label="Memuat riwayat">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-10 rounded-md bg-light-surface-container animate-pulse" />
              ))}
            </div>
          ) : data.ledger.length === 0 ? (
            <p className="py-gutter-sm font-body text-body-sm text-light-muted">Belum ada aktivitas kredit. Top up via QRIS untuk mulai render.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-light-outline max-h-[300px] overflow-y-auto -mx-1 px-1">
              {data.ledger.map((l) => {
                const meta = REASON_LABEL[l.reason] ?? { label: l.reason, icon: "receipt_long" };
                const plus = l.amount > 0;
                return (
                  <li key={l.id} className="flex items-center justify-between gap-gutter-sm py-2">
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <span className="w-8 h-8 shrink-0 rounded-full bg-light-surface border border-light-outline inline-flex items-center justify-center text-light-muted">
                        <Icon name={meta.icon} className="text-[16px]" />
                      </span>
                      <div className="flex flex-col min-w-0">
                        <span className="font-label text-label-md text-light-on-surface truncate">{meta.label}</span>
                        <span className="font-body text-body-sm text-light-muted truncate">
                          {formatDate(l.createdAt, true)}
                          {l.referenceId && l.referenceId !== "seed" ? ` · Ref ${l.referenceId.length > 14 ? l.referenceId.slice(0, 8) + "…" : l.referenceId}` : ""}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end shrink-0">
                      <span className={cn("font-label text-label-md tabular-nums", plus ? "text-emerald-deep" : "text-light-error")}>
                        {plus ? "+" : ""}
                        {l.amount} Kredit
                      </span>
                      {l.balanceAfter !== null ? <span className="font-body text-[11px] leading-4 text-light-muted tabular-nums">Saldo {l.balanceAfter}</span> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm">
        <ButtonLink href="/pricing" onClick={onClose} size="lg" icon="qr_code_2" className="flex-1">
          Top Up Kredit
        </ButtonLink>
        <ButtonLink href="/project" onClick={onClose} variant="outline" size="lg" icon="movie">
          Lihat Proyek Saya
        </ButtonLink>
      </div>
    </div>
  );
}
