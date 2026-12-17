"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { CopyButton } from "@/components/ui/CopyButton";
import { Modal } from "@/components/ui/Modal";
import { useSession } from "@/components/providers/SessionProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { CheckoutModal, type CheckoutPaidResult } from "@/components/checkout/CheckoutModal";
import { cheapestPackageFor, recommendPackageFor } from "@/components/checkout/packages";
import { api, ApiError } from "@/lib/api-client";
import { getAction, listVideoActions, type Action, type ActionCode } from "@/lib/pricing";
import { cn, formatRupiah } from "@/lib/format";

export type PreviewData = {
  id: string;
  status: string;
  input: { productName: string; benefits: string; audience: string; style: string; styleLabel: string };
  hooks: Array<{ text: string; angle: string }>;
  imageUrl: string | null;
  productImageUrl: string | null;
  createdAt: string;
};

const LOOKS = [
  { label: "Nadia • Kamar Estetik", locked: false },
  { label: "Sari • Cahaya Pagi", locked: true },
  { label: "Rina • Close-Up", locked: true },
];
const VISIBLE_HOOKS = 3;
const POPULAR: ActionCode = "video_hemat_10";

function renderActions(): Action[] {
  const img = getAction("image_ad");
  return [...listVideoActions(), ...(img ? [img] : [])];
}
const ACTIONS = renderActions();

/** Hasil Preview (hasil_preview_kilatads_ai_veed_style) + conversion to a paid render. */
export function PreviewView({ id, initialMode }: { id: string; initialMode: "video" | "image" }) {
  const router = useRouter();
  const toast = useToast();
  const { user, loading: sessionLoading, mockMode, refresh } = useSession();
  const [state, setState] = useState<{ status: "loading" } | { status: "notfound" } | { status: "error"; message: string } | { status: "ready"; data: PreviewData }>({ status: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [hookIndex, setHookIndex] = useState(0);
  const [showAllHooks, setShowAllHooks] = useState(false);
  const [lockHint, setLockHint] = useState(false);
  const actions = ACTIONS;
  const [actionCode, setActionCode] = useState<ActionCode>(initialMode === "image" ? "image_ad" : "video_hemat_5");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [creating, setCreating] = useState(false);
  const [checkoutPkg, setCheckoutPkg] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<PreviewData>(`/api/preview/${id}`)
      .then((data) => alive && setState({ status: "ready", data }))
      .catch((e) => {
        if (!alive) return;
        if (e instanceof ApiError && e.status === 404) setState({ status: "notfound" });
        else setState({ status: "error", message: e instanceof ApiError ? e.message : "Gagal memuat preview." });
      });
    return () => {
      alive = false;
    };
  }, [id, reloadKey]);

  const action = actions.find((a) => a.code === actionCode) ?? actions[0];
  const hasEnough = !!user && user.credits >= action.credits;
  const cheapest = cheapestPackageFor(action.code);
  const data = state.status === "ready" ? state.data : null;

  const openCheckout = (required?: number) => setCheckoutPkg(recommendPackageFor(action.code, required));

  async function createJob() {
    setCreating(true);
    try {
      const r = await api<{ jobId: string }>("/api/jobs/create", {
        body: { previewId: id, action: action.code, hookIndex, ...(mockMode && simulateFailure ? { simulateFailure: true } : {}) },
      });
      setConfirmOpen(false);
      await refresh();
      toast({ tone: "success", title: "Render dimulai!", description: `${action.label} sedang diproses.` });
      router.push(`/project/${r.jobId}`);
    } catch (e) {
      setCreating(false);
      setConfirmOpen(false);
      if (e instanceof ApiError && (e.status === 401 || e.status === 402)) {
        if (e.status === 402) toast({ tone: "info", title: "Kredit belum cukup", description: `Butuh ${String(e.data.required ?? action.credits)} kredit, saldo ${String(e.data.balance ?? 0)}. Top up via QRIS dulu ya.` });
        openCheckout(typeof e.data.required === "number" ? e.data.required : undefined);
      } else {
        toast({ tone: "error", title: "Render gagal dimulai", description: e instanceof ApiError ? e.message : "Periksa koneksi lalu coba lagi." });
      }
    }
  }

  function startRender() {
    if (hasEnough) setConfirmOpen(true);
    else openCheckout();
  }

  async function onPaid(r: CheckoutPaidResult) {
    setCheckoutPkg(null);
    toast({ tone: "success", title: `Pembayaran berhasil! +${r.creditsAdded} kredit`, description: "Memulai render otomatis…" });
    await createJob();
  }

  if (state.status === "loading") return <PreviewSkeleton />;
  if (state.status === "notfound")
    return (
      <EmptyState icon="search_off" title="Preview tidak ditemukan" body="Link preview ini tidak valid atau sudah dihapus. Buat preview baru gratis dari foto produkmu.">
        <ButtonLink href="/" icon="add">
          Buat Preview Baru
        </ButtonLink>
      </EmptyState>
    );
  if (state.status === "error")
    return (
      <EmptyState icon="cloud_off" title="Gagal memuat preview" body={state.message}>
        <Button icon="refresh" onClick={() => { setState({ status: "loading" }); setReloadKey((k) => k + 1); }}>
          Coba Lagi
        </Button>
      </EmptyState>
    );

  const d = data!;
  const selectedHook = d.hooks[hookIndex] ?? d.hooks[0];
  const hooksShown = showAllHooks ? d.hooks : d.hooks.slice(0, VISIBLE_HOOKS);
  const hiddenCount = Math.max(0, d.hooks.length - VISIBLE_HOOKS);
  const isVideo = action.jobType !== "image_pack";

  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pt-gutter-lg pb-section flex flex-col gap-gutter-lg">
      {/* Back & prompt summary bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md pb-gutter-md border-b border-light-outline">
        <div className="flex flex-wrap items-center gap-gutter-md min-w-0">
          <Link href="/" className="inline-flex items-center gap-gutter-xs px-3 py-1.5 rounded-full bg-light-surface-card border border-light-outline font-label text-label-md text-light-on-surface hover:bg-light-surface-container transition-colors duration-state-change">
            <Icon name="arrow_back" className="text-body-lg" />
            Ubah Prompt
          </Link>
          <div className="flex flex-col min-w-0">
            <h1 className="font-headline text-headline-md text-light-on-surface">Hasil Preview Gratis</h1>
            <p className="font-body text-body-sm text-light-muted truncate">
              {d.input.productName} • Gaya {d.input.styleLabel} • {d.input.audience}
            </p>
          </div>
        </div>
        <span className="self-start sm:self-auto inline-flex items-center gap-gutter-xs px-3 py-1 rounded-full bg-lime-soft text-light-on-primary-container font-label text-label-sm">
          <Icon name="check_circle" className="text-body-md" />
          Preview Gratis Siap
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        {/* Left: 9:16 concept */}
        <div className="lg:col-span-5 flex flex-col gap-gutter-md lg:sticky lg:top-20">
          <div className="bg-light-surface-card border border-light-outline rounded-lg p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-md text-light-on-surface">Foto Konsep AI (9:16)</span>
              <span className="font-label text-label-sm text-light-muted">Talent: Nadia (AI)</span>
            </div>

            <div className="relative aspect-[9/16] w-full max-w-[260px] mx-auto rounded-md overflow-hidden border border-light-outline bg-light-surface-container">
              {d.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={d.imageUrl} alt={`Preview AI influencer memegang ${d.input.productName}`} className="w-full h-full object-cover" />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center text-light-muted">
                  <Icon name="image_not_supported" className="text-[40px]" />
                </span>
              )}
              <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-light-secondary text-light-on-secondary font-label text-label-sm tracking-wider opacity-90">PREVIEW</span>
              {selectedHook ? (
                <div className="absolute inset-x-3 bottom-3 p-3 rounded bg-light-secondary text-light-on-secondary opacity-95" aria-live="polite">
                  <p className="font-label text-label-md text-center text-balance line-clamp-4">“{selectedHook.text}”</p>
                </div>
              ) : null}
            </div>

            <div className="flex flex-col items-center gap-gutter-xs">
              <div className="flex flex-wrap items-center justify-center gap-gutter-xs" role="group" aria-label="Pilihan look AI influencer">
                {LOOKS.map((l, i) =>
                  l.locked ? (
                    <button
                      key={l.label}
                      type="button"
                      aria-disabled="true"
                      onClick={() => setLockHint(true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-surface border border-light-outline text-light-muted font-label text-label-sm cursor-not-allowed"
                    >
                      <Icon name="lock" className="text-[14px]" />
                      {l.label}
                    </button>
                  ) : (
                    <span key={l.label} aria-current={i === 0 ? "true" : undefined} className="px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm">
                      {l.label}
                    </span>
                  ),
                )}
              </div>
              <p className={cn("font-body text-body-sm text-center transition-colors", lockHint ? "text-light-on-surface" : "text-light-muted")} role={lockHint ? "status" : undefined}>
                <Icon name="info" className="text-[14px] mr-1" />
                Look Sari &amp; Rina tersedia setelah render — preview gratis membuat 1 look.
              </p>
            </div>

            {d.productImageUrl ? (
              <div className="flex items-center gap-gutter-sm pt-gutter-sm border-t border-light-outline">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={d.productImageUrl} alt="Foto produk asli" className="w-10 h-10 rounded object-cover border border-light-outline bg-light-surface" />
                <span className="font-body text-body-sm text-light-muted">Foto produk aslimu — label &amp; kemasan dijaga tetap utuh saat render.</span>
              </div>
            ) : null}
          </div>
        </div>

        {/* Right: hooks + conversion */}
        <div className="lg:col-span-7 flex flex-col gap-gutter-md">
          <div className="flex flex-col">
            <h2 className="font-headline text-title-lg text-light-on-surface">{d.hooks.length} Skrip Hook TikTok Siap Pakai</h2>
            <p className="font-body text-body-sm text-light-muted">Klik kartu untuk memilih hook yang akan dirender ke video. Semua sudah dicek dari kata terlarang iklan.</p>
          </div>

          <div role="radiogroup" aria-label="Pilih hook" className="flex flex-col gap-gutter-sm">
            {hooksShown.map((h, i) => {
              const selected = i === hookIndex;
              return (
                <div
                  key={i}
                  role="radio"
                  aria-checked={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setHookIndex(i)}
                  onKeyDown={(e) => {
                    if (e.key === " " || e.key === "Enter") {
                      e.preventDefault();
                      setHookIndex(i);
                    }
                    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                      e.preventDefault();
                      const next = (i + (e.key === "ArrowDown" ? 1 : -1) + hooksShown.length) % hooksShown.length;
                      setHookIndex(next);
                      const nodes = e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="radio"]');
                      nodes?.[next]?.focus();
                    }
                  }}
                  className={cn(
                    "cursor-pointer rounded-md p-gutter-md flex flex-col gap-gutter-sm transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary",
                    selected ? "bg-light-surface border-2 border-lime-hover" : "bg-light-surface-card border border-light-outline hover:border-light-outline-strong m-px",
                  )}
                >
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <div className="flex flex-wrap items-center gap-gutter-xs">
                      <span className="px-2.5 py-0.5 rounded-full bg-lime-soft text-light-on-primary-container font-label text-label-sm">Hook #{i + 1} • 0–3 Detik</span>
                      {selected ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm">
                          <Icon name="check" className="text-[14px]" />
                          Dipilih
                        </span>
                      ) : (
                        <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-surface border border-light-outline text-light-muted font-label text-label-sm">Pilih Hook Ini</span>
                      )}
                      {h.angle ? <span className="font-label text-label-sm text-light-muted">{h.angle}</span> : null}
                    </div>
                    <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <CopyButton text={h.text} size="sm" />
                    </span>
                  </div>
                  <p className="font-body text-body-md text-light-on-surface text-pretty">“{h.text}”</p>
                </div>
              );
            })}
            {hiddenCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setShowAllHooks((v) => !v);
                  if (showAllHooks && hookIndex >= VISIBLE_HOOKS) setHookIndex(0);
                }}
                aria-expanded={showAllHooks}
                className="self-start inline-flex items-center gap-gutter-xs font-label text-label-md text-light-muted hover:text-light-on-surface transition-colors duration-state-change"
              >
                <Icon name={showAllHooks ? "expand_less" : "expand_more"} className="text-body-lg" />
                {showAllHooks ? `Sembunyikan ${hiddenCount} hook` : `Lihat ${hiddenCount} hook lainnya`}
              </button>
            ) : null}
          </div>

          {/* Conversion card */}
          <div id="render" className="mt-gutter-xs bg-light-surface border-2 border-light-secondary rounded-lg p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md shadow-sm scroll-mt-20">
            <div className="flex items-start justify-between gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center gap-gutter-xs">
                  <Icon name="qr_code_2" className="text-light-on-surface text-title-lg" />
                  <h3 className="font-headline text-title-md text-light-on-surface">Render Video Sekarang</h3>
                </div>
                <p className="font-body text-body-sm text-light-muted">Tanpa watermark • voiceover Indonesia + subtitle TikTok • kredit kembali otomatis jika render gagal.</p>
              </div>
              {user ? (
                <Badge tone="lime" icon="toll" className="shrink-0 tabular-nums">
                  Saldo {user.credits}
                </Badge>
              ) : null}
            </div>

            <div role="radiogroup" aria-label="Pilih hasil render" className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              {actions.map((a) => {
                const active = a.code === action.code;
                return (
                  <button
                    key={a.code}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setActionCode(a.code)}
                    className={cn(
                      "relative text-left rounded-md p-gutter-md flex flex-col gap-1 transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary",
                      active ? "bg-light-surface border-2 border-lime-hover" : "bg-light-surface-card border border-light-outline hover:border-light-outline-strong m-px",
                    )}
                  >
                    <span className="flex items-center justify-between gap-gutter-sm">
                      <span className="inline-flex items-center gap-1.5 font-headline text-title-md text-light-on-surface">
                        <Icon name={a.jobType === "image_pack" ? "image" : "movie"} className="text-body-lg" />
                        {a.label}
                      </span>
                      {a.code === POPULAR ? <span className="px-2 py-0.5 rounded-full bg-lime-soft text-light-on-primary-container font-label text-label-sm">Laris</span> : null}
                    </span>
                    <span className="font-body text-body-sm text-light-muted">
                      {[a.resolution, a.durationSec ? `${a.durationSec} dtk` : "9:16", a.model].filter(Boolean).join(" • ")}
                    </span>
                    <span className={cn("font-label text-label-lg tabular-nums", active ? "text-light-on-surface" : "text-light-on-surface-container")}>{a.credits} kredit</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-gutter-md pt-gutter-sm border-t border-light-outline">
              <p className="font-body text-body-sm text-light-muted tabular-nums">
                Hook #{hookIndex + 1} dipilih • <span className="font-label text-label-md text-light-on-surface">{action.credits} kredit</span>
                {hasEnough ? (
                  <> • sisa saldo {user!.credits - action.credits} kredit</>
                ) : cheapest ? (
                  <>
                    {" "}• Mulai <span className="font-label text-label-md text-light-on-surface">{formatRupiah(cheapest.grossAmount)}</span> via QRIS ({cheapest.name})
                  </>
                ) : null}
              </p>
              <Button size="lg" iconRight="arrow_forward" onClick={startRender} loading={creating} disabled={sessionLoading} className="shrink-0">
                {isVideo ? "Render Video Sekarang" : "Render Foto Iklan"}
              </Button>
            </div>
            {!hasEnough ? (
              <p className="-mt-gutter-xs font-body text-body-sm text-light-muted">
                {user ? `Saldo ${user.credits} kredit belum cukup — ` : "Belum punya kredit? "}
                bayar QRIS sekali, render langsung jalan.{" "}
                <Link href={`/pricing?preview=${d.id}`} className="font-label text-light-on-surface underline underline-offset-2 hover:text-light-muted">
                  Bandingkan semua paket
                </Link>
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {/* Confirm (enough credits) */}
      <Modal open={confirmOpen} onClose={() => !creating && setConfirmOpen(false)} size="sm" title="Mulai render?">
        {user ? (
          <div className="flex flex-col gap-gutter-md">
            <p className="font-body text-body-lg text-light-on-surface">
              Pakai <b className="font-label">{action.credits} kredit</b> dari saldo <b className="font-label">{user.credits}</b>?
            </p>
            <dl className="rounded-md bg-light-surface-card border border-light-outline p-gutter-md flex flex-col gap-1.5 font-body text-body-sm">
              <Row k="Hasil" v={action.label} />
              <Row k="Kualitas" v={[action.resolution, action.durationSec ? `${action.durationSec} detik` : null].filter(Boolean).join(" • ")} />
              <Row k="Hook" v={`#${hookIndex + 1}`} />
              <Row k="Sisa saldo" v={`${user.credits - action.credits} kredit`} />
            </dl>
            {mockMode ? (
              <label className="flex items-start gap-gutter-sm rounded-md border border-dashed border-light-outline-strong px-gutter-md py-2.5 cursor-pointer">
                <input type="checkbox" checked={simulateFailure} onChange={(e) => setSimulateFailure(e.target.checked)} className="mt-0.5 accent-light-secondary" />
                <span className="font-body text-body-sm text-light-muted">Mode mock: simulasikan render gagal (uji auto-refund kredit).</span>
              </label>
            ) : null}
            <div className="flex flex-col-reverse sm:flex-row gap-gutter-sm">
              <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={creating} className="sm:flex-1">
                Batal
              </Button>
              <Button onClick={createJob} loading={creating} iconRight="arrow_forward" className="sm:flex-1">
                Ya, Render Sekarang
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <CheckoutModal
        open={!!checkoutPkg}
        onClose={() => setCheckoutPkg(null)}
        initialPackageCode={checkoutPkg ?? undefined}
        preview={{ id: d.id, productName: d.input.productName, imageUrl: d.imageUrl, detail: `Hook #${hookIndex + 1} • ${action.label}${action.resolution ? ` • ${action.resolution}` : ""}` }}
        onPaid={onPaid}
      />
    </section>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between gap-gutter-md">
      <dt className="text-light-muted">{k}</dt>
      <dd className="font-label text-light-on-surface text-right">{v}</dd>
    </div>
  );
}

function EmptyState({ icon, title, body, children }: { icon: string; title: string; body: string; children: ReactNode }) {
  return (
    <section className="max-w-[560px] w-full mx-auto px-gutter-md py-section flex flex-col items-center text-center gap-gutter-md">
      <span className="w-14 h-14 rounded-full bg-light-surface-container text-light-muted inline-flex items-center justify-center">
        <Icon name={icon} className="text-[28px]" />
      </span>
      <h1 className="font-headline text-headline-md text-light-on-surface">{title}</h1>
      <p className="font-body text-body-md text-light-muted">{body}</p>
      {children}
    </section>
  );
}

function PreviewSkeleton() {
  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pt-gutter-lg pb-section flex flex-col gap-gutter-lg" aria-busy="true" aria-label="Memuat preview">
      <div className="flex items-center gap-gutter-md pb-gutter-md border-b border-light-outline">
        <div className="skeleton h-8 w-28 rounded-full" />
        <div className="flex flex-col gap-2">
          <div className="skeleton h-6 w-56 rounded" />
          <div className="skeleton h-4 w-72 rounded" />
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl">
        <div className="lg:col-span-5 rounded-lg border border-light-outline p-gutter-lg flex flex-col gap-gutter-md">
          <div className="skeleton aspect-[9/16] w-full max-w-[260px] mx-auto rounded-md" />
          <div className="skeleton h-8 w-full rounded-full" />
        </div>
        <div className="lg:col-span-7 flex flex-col gap-gutter-sm">
          <div className="skeleton h-7 w-64 rounded" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-24 w-full rounded-md" />
          ))}
          <div className="skeleton h-44 w-full rounded-lg mt-gutter-xs" />
        </div>
      </div>
    </section>
  );
}
