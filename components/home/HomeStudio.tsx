"use client";
import { useCallback, useEffect, useId, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { inputClass } from "@/components/ui/Field";
import { useSession } from "@/components/providers/SessionProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { api, ApiError } from "@/lib/api-client";
import { PRICING } from "@/lib/pricing";
import { PROMPTS, type StyleCode } from "@/lib/prompts";
import { cn } from "@/lib/format";
import { GENERATION_STAGES, PRESETS, SAMPLE_PHOTOS, STYLE_CARDS, type Brief, type SamplePhoto } from "./data";
import { QuotaLimitModal } from "./QuotaLimitModal";

type Mode = "video" | "image";
type Photo = { file: File; url: string; sample?: boolean };
type FieldKey = "productName" | "benefits" | "audience" | "photo";

const ACCEPT = ["image/jpeg", "image/png"];
const MAX_BYTES = PRICING.freePreview.maxUploadMb * 1024 * 1024;
const EMPTY: Brief = { productName: "", benefits: "", audience: "", style: "racun_shopee" };

function validate(b: Brief, photo: Photo | null) {
  const e: Partial<Record<FieldKey, string>> = {};
  if (b.productName.trim().length < 2) e.productName = "Isi nama produk (min. 2 karakter).";
  if (b.benefits.trim().length < 8) e.benefits = "Ceritakan keunggulan utama (min. 8 karakter).";
  if (b.audience.trim().length < 3) e.audience = "Isi target audiens (min. 3 karakter).";
  if (!photo) e.photo = "Upload 1 foto produk (.jpg / .png) atau pakai foto contoh.";
  return e;
}

/** Hero + structured prompt box + "Gaya Iklan Populer" (from kilatads_ai_home_veed_style). */
export function HomeStudio() {
  const router = useRouter();
  const toast = useToast();
  const { mockMode } = useSession();
  const [mode, setMode] = useState<Mode>("video");
  const [brief, setBrief] = useState<Brief>(EMPTY);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [stage, setStage] = useState(0);
  const [loadingSample, setLoadingSample] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [quota, setQuota] = useState<{ resetAt: string | null } | null>(null);
  const [resetting, setResetting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const uid = useId();
  const ids = { name: `${uid}-name`, benefits: `${uid}-benefits`, audience: `${uid}-audience`, file: `${uid}-file` };

  // Free object URLs of replaced photos.
  useEffect(() => {
    const url = photo?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [photo?.url]);

  // Advance the staged loading copy while the request runs.
  useEffect(() => {
    if (!submitting) return;
    const t = setInterval(() => setStage((s) => Math.min(s + 1, GENERATION_STAGES.length - 1)), 1500);
    return () => clearInterval(t);
  }, [submitting]);

  const update = (patch: Partial<Brief>) => {
    setBrief((b) => ({ ...b, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      for (const k of Object.keys(patch)) delete next[k as FieldKey];
      return next;
    });
  };

  const acceptFile = useCallback((f: File | undefined | null, sample = false) => {
    if (!f) return;
    if (!ACCEPT.includes(f.type)) {
      setErrors((e) => ({ ...e, photo: "Format foto harus .jpg atau .png." }));
      return;
    }
    if (f.size > MAX_BYTES) {
      setErrors((e) => ({ ...e, photo: `Ukuran foto maksimal ${PRICING.freePreview.maxUploadMb} MB (fotomu ${(f.size / 1024 / 1024).toFixed(1)} MB).` }));
      return;
    }
    setPhoto({ file: f, url: URL.createObjectURL(f), sample });
    setErrors((e) => ({ ...e, photo: undefined }));
  }, []);

  const loadSample = useCallback(
    async (s: SamplePhoto) => {
      setLoadingSample(true);
      try {
        const res = await fetch(s.url);
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        acceptFile(new File([blob], s.fileName, { type: blob.type || "image/png" }), true);
      } catch {
        toast({ tone: "error", title: "Foto contoh gagal dimuat", description: "Coba upload foto produkmu sendiri." });
      } finally {
        setLoadingSample(false);
      }
    },
    [acceptFile, toast],
  );

  function applyPreset(presetId: string, style?: StyleCode, scroll = false) {
    const p = PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setBrief({ ...p.brief, style: style ?? p.brief.style });
    setErrors({});
    if (p.sample && (!photo || photo.sample)) void loadSample(SAMPLE_PHOTOS[p.sample]);
    if (scroll) {
      document.getElementById("prompt-studio")?.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => nameRef.current?.focus({ preventScroll: true }), 400);
    }
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    const errs = validate(brief, photo);
    setErrors(errs);
    if (Object.keys(errs).length) {
      const first = (["productName", "benefits", "audience"] as const).find((k) => errs[k]);
      if (first) document.getElementById(first === "productName" ? ids.name : first === "benefits" ? ids.benefits : ids.audience)?.focus();
      return;
    }
    const fd = new FormData();
    fd.set("productName", brief.productName.trim());
    fd.set("benefits", brief.benefits.trim());
    fd.set("audience", brief.audience.trim());
    fd.set("style", brief.style);
    fd.set("photo", photo!.file);
    setStage(0);
    setSubmitting(true);
    try {
      const r = await api<{ previewId: string }>("/api/preview", { form: fd });
      setStage(GENERATION_STAGES.length - 1);
      router.push(`/preview/${r.previewId}${mode === "image" ? "?mode=image" : ""}`);
      // keep the loading state until the route changes
    } catch (err) {
      setSubmitting(false);
      if (err instanceof ApiError && err.status === 429) {
        setQuota({ resetAt: typeof err.data.resetAt === "string" ? err.data.resetAt : null });
      } else if (err instanceof ApiError && err.status === 400 && typeof err.data.field === "string") {
        setErrors({ [err.data.field as FieldKey]: err.message });
      } else {
        toast({ tone: "error", title: "Preview gagal dibuat", description: err instanceof ApiError ? err.message : "Periksa koneksi internet lalu coba lagi." });
      }
    }
  }

  async function mockReset() {
    setResetting(true);
    try {
      await api("/api/preview/limit", { method: "DELETE" });
      setQuota(null);
      toast({ tone: "success", title: "Kuota preview direset", description: "Membuat preview lagi…" });
      void submit();
    } catch (err) {
      toast({ tone: "error", title: "Gagal reset kuota", description: err instanceof ApiError ? err.message : undefined });
    } finally {
      setResetting(false);
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragOver(false);
    acceptFile(e.dataTransfer.files?.[0]);
  }

  const modes: Array<{ value: Mode; icon: string; label: string }> = [
    { value: "video", icon: "videocam", label: "Buat Video Iklan AI" },
    { value: "image", icon: "face_retouching_natural", label: "Pakai AI Influencer" },
  ];

  return (
    <>
      <section id="prompt-studio" className="scroll-mt-20 max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pt-gutter-xl pb-gutter-lg flex flex-col items-center text-center gap-gutter-md">
        <div className="inline-flex items-center gap-gutter-xs px-3.5 py-1 rounded-full bg-light-surface-card border border-light-outline">
          <Icon name="verified" className="text-light-on-surface text-body-md" />
          <span className="font-label text-label-sm text-light-muted">Khusus Seller UMKM &amp; Kreator Indonesia • Bayar Eceran QRIS</span>
        </div>

        <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-light-on-surface text-balance">Bikin Video Iklan UGC, Tanpa Sewa Studio</h1>

        <p className="font-body text-body-lg text-light-on-surface">
          <span className="bg-lime-accent text-light-on-primary px-2.5 py-1 rounded-sm font-medium [box-decoration-break:clone] leading-[2]">
            Upload foto produk. AI buatkan skrip, model lokal &amp; subtitle dalam 3 menit.
          </span>
        </p>

        <div role="tablist" aria-label="Mode Pembuatan Iklan" className="mt-gutter-xs inline-flex flex-wrap items-center justify-center gap-gutter-sm">
          {modes.map((m) => {
            const active = mode === m.value;
            return (
              <button
                key={m.value}
                role="tab"
                type="button"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() => setMode(m.value)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight" || e.key === "ArrowLeft") setMode(mode === "video" ? "image" : "video");
                }}
                className={cn(
                  "inline-flex items-center gap-gutter-xs px-gutter-md py-2 rounded-full font-label text-label-md transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary",
                  active ? "bg-light-primary text-light-on-primary" : "bg-lime-soft text-light-on-primary-container hover:bg-light-primary",
                )}
              >
                <Icon name={m.icon} className="text-body-lg" />
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Structured prompt box */}
        <form ref={formRef} onSubmit={submit} noValidate className="w-full max-w-[820px] mt-gutter-xs text-left" aria-describedby={`${uid}-mode-hint`}>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            className={cn(
              "relative bg-light-surface border rounded-xl p-gutter-md sm:p-gutter-lg shadow-sm flex flex-col gap-gutter-md focus-within:border-light-secondary transition-colors duration-state-change",
              dragOver ? "border-lime-hover ring-4 ring-lime-soft" : "border-light-outline",
            )}
          >
            <p id={`${uid}-mode-hint`} className="font-body text-body-sm text-light-muted">
              {mode === "video"
                ? "Hasil gratis: 5 hook TikTok + 1 foto konsep AI influencer. Lanjut render jadi video bersuara + subtitle."
                : "Hasil gratis: foto AI influencer lokal memegang produkmu + 5 hook. Lanjut render jadi Foto Iklan 9:16 tanpa watermark."}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <StudioField id={ids.name} label="Nama Produk" error={errors.productName}>
                <input
                  ref={nameRef}
                  id={ids.name}
                  value={brief.productName}
                  onChange={(e) => update({ productName: e.target.value })}
                  maxLength={80}
                  autoComplete="off"
                  placeholder="contoh: Serum Wajah Glowing 30ml"
                  aria-invalid={errors.productName ? true : undefined}
                  aria-describedby={errors.productName ? `${ids.name}-err` : undefined}
                  className={cn(inputClass, "bg-light-surface-card")}
                />
              </StudioField>
              <StudioField id={ids.audience} label="Target Audiens" error={errors.audience}>
                <input
                  id={ids.audience}
                  value={brief.audience}
                  onChange={(e) => update({ audience: e.target.value })}
                  maxLength={120}
                  autoComplete="off"
                  placeholder="contoh: Wanita 18–30 thn, kulit kusam"
                  aria-invalid={errors.audience ? true : undefined}
                  aria-describedby={errors.audience ? `${ids.audience}-err` : undefined}
                  className={cn(inputClass, "bg-light-surface-card")}
                />
              </StudioField>
            </div>

            <StudioField id={ids.benefits} label="Keunggulan Utama" error={errors.benefits} counter={`${brief.benefits.length}/400`}>
              <textarea
                id={ids.benefits}
                rows={2}
                value={brief.benefits}
                onChange={(e) => update({ benefits: e.target.value })}
                maxLength={400}
                placeholder="Ceritakan keunggulan produkmu (contoh: cerah dalam 7 hari, tekstur ringan, aman BPOM)…"
                aria-invalid={errors.benefits ? true : undefined}
                aria-describedby={errors.benefits ? `${ids.benefits}-err` : undefined}
                className={cn(inputClass, "bg-light-surface-card resize-none text-body-lg")}
              />
            </StudioField>

            <div className="flex flex-col gap-1.5">
              <span id={`${uid}-style`} className="font-label text-label-md text-light-on-surface">
                Gaya Bahasa <span className="text-light-error">*</span>
              </span>
              <div role="radiogroup" aria-labelledby={`${uid}-style`} className="flex flex-wrap gap-gutter-sm">
                {PROMPTS.styles.map((s) => {
                  const active = brief.style === s.code;
                  return (
                    <button
                      key={s.code}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      title={s.description}
                      onClick={() => update({ style: s.code as StyleCode })}
                      className={cn(
                        "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-label text-label-md border transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary",
                        active ? "bg-light-secondary border-light-secondary text-light-on-secondary" : "bg-light-surface-card border-light-outline text-light-muted hover:text-light-on-surface hover:border-light-outline-strong",
                      )}
                    >
                      {active ? <Icon name="check" className="text-[16px]" /> : null}
                      {s.label}
                    </button>
                  );
                })}
              </div>
              <p className="font-body text-body-sm text-light-muted">{PROMPTS.styles.find((s) => s.code === brief.style)?.description}</p>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-gutter-md pt-gutter-sm border-t border-light-outline">
              <div className="flex flex-wrap items-center gap-gutter-sm min-w-0">
                <input
                  ref={fileRef}
                  id={ids.file}
                  type="file"
                  accept="image/jpeg,image/png"
                  className="sr-only"
                  aria-describedby={`${ids.file}-hint`}
                  onChange={(e) => {
                    acceptFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                {photo ? (
                  <div className="inline-flex items-center gap-gutter-sm rounded-full bg-light-surface-card border border-light-outline pl-1 pr-1.5 py-1 max-w-full">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.url} alt="Foto produk terpilih" className="w-9 h-9 rounded-full object-cover border border-light-outline bg-light-surface shrink-0" />
                    <span className="flex flex-col min-w-0">
                      <span className="font-label text-label-sm text-light-on-surface truncate max-w-[180px]">{photo.file.name}</span>
                      <span className="font-body text-[11px] leading-4 text-light-muted">
                        {photo.sample ? "Foto contoh" : `${(photo.file.size / 1024 / 1024).toFixed(1)} MB`}
                      </span>
                    </span>
                    <label htmlFor={ids.file} className="cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center text-light-muted hover:text-light-on-surface hover:bg-light-surface-container" title="Ganti foto">
                      <Icon name="swap_horiz" className="text-[18px]" />
                      <span className="sr-only">Ganti foto</span>
                    </label>
                    <button type="button" onClick={() => setPhoto(null)} className="w-7 h-7 rounded-full inline-flex items-center justify-center text-light-muted hover:text-light-error hover:bg-red-50" aria-label="Hapus foto">
                      <Icon name="close" className="text-[18px]" />
                    </button>
                  </div>
                ) : (
                  <label htmlFor={ids.file} className="inline-flex items-center gap-gutter-sm cursor-pointer group rounded-full focus-within:ring-2 focus-within:ring-light-secondary">
                    <span className={cn("w-8 h-8 rounded-full border inline-flex items-center justify-center transition-colors duration-state-change", errors.photo ? "bg-red-50 border-red-200 text-light-error" : "bg-light-surface-container border-light-outline text-light-on-surface group-hover:bg-light-surface-card")}>
                      <Icon name="add" className="text-title-md" />
                    </span>
                    <span className="font-label text-label-md text-light-on-surface">Upload Foto Produk</span>
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => loadSample(brief.productName.toLowerCase().includes("kopi") ? SAMPLE_PHOTOS.kopi : SAMPLE_PHOTOS.serum)}
                  disabled={loadingSample}
                  className="inline-flex items-center gap-gutter-xs px-3 py-1.5 rounded-full bg-light-surface-card border border-light-outline text-light-muted hover:text-light-on-surface font-label text-label-sm transition-colors duration-state-change disabled:opacity-60"
                >
                  {loadingSample ? <Spinner /> : <Icon name="image" className="text-body-md" />}
                  Coba Foto Contoh
                </button>
              </div>

              <Button type="submit" size="lg" loading={submitting} className="w-full sm:w-auto pr-2 gap-gutter-sm">
                Buat Preview Gratis Sekarang
                <span className="w-8 h-8 -my-1 rounded-full bg-light-secondary text-light-primary inline-flex items-center justify-center" aria-hidden="true">
                  <Icon name="arrow_forward" className="text-title-md" />
                </span>
              </Button>
            </div>
            <p id={`${ids.file}-hint`} className={cn("-mt-gutter-sm font-body text-body-sm", errors.photo ? "text-light-error" : "text-light-muted")} role={errors.photo ? "alert" : undefined}>
              {errors.photo ?? `.jpg / .png maks. ${PRICING.freePreview.maxUploadMb} MB • bisa drag & drop • Gratis ${PRICING.freePreview.maxPerWindow}x per ${PRICING.freePreview.windowHours} jam, tanpa login.`}
            </p>

            {submitting ? <GeneratingOverlay stage={stage} /> : null}
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-center gap-gutter-sm" aria-label="Isi cepat contoh produk">
          {PRESETS.filter((p) => p.chip).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className="px-3 py-1 rounded-full bg-light-surface-card border border-light-outline font-label text-label-sm text-light-muted hover:text-light-on-surface hover:border-light-outline-strong transition-colors duration-state-change"
            >
              {p.chip}
            </button>
          ))}
        </div>
      </section>

      <section id="gaya-populer" className="scroll-mt-20 max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pt-gutter-md pb-section flex flex-col gap-gutter-md">
        <header className="flex items-center justify-between gap-gutter-md">
          <h2 className="font-headline text-title-lg text-light-on-surface">Gaya Iklan Populer</h2>
          <span className="font-label text-label-md text-light-muted">Klik kartu untuk isi otomatis</span>
        </header>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-gutter-md items-stretch">
          {STYLE_CARDS.map((c) => (
            <StyleCardButton key={c.id} card={c} onPick={() => applyPreset(c.presetId, c.style, true)} />
          ))}
        </div>
      </section>

      <QuotaLimitModal open={!!quota} resetAt={quota?.resetAt ?? null} onClose={() => setQuota(null)} mockMode={mockMode} onMockReset={mockReset} resetting={resetting} />
    </>
  );
}

function StudioField({ id, label, error, counter, children }: { id: string; label: string; error?: string; counter?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-gutter-sm">
        <label htmlFor={id} className="font-label text-label-md text-light-on-surface">
          {label} <span className="text-light-error">*</span>
        </label>
        {counter ? <span className="font-body text-[11px] text-light-muted tabular-nums">{counter}</span> : null}
      </div>
      {children}
      {error ? (
        <p id={`${id}-err`} role="alert" className="inline-flex items-center gap-1 font-body text-body-sm text-light-error">
          <Icon name="error" className="text-[15px]" />
          {error}
        </p>
      ) : null}
    </div>
  );
}

function GeneratingOverlay({ stage }: { stage: number }) {
  const pct = Math.round(((stage + 1) / GENERATION_STAGES.length) * 100);
  return (
    <div className="absolute inset-0 z-10 rounded-xl bg-light-surface/95 backdrop-blur-[1px] flex flex-col items-center justify-center gap-gutter-md p-gutter-lg animate-fade-in" role="status" aria-live="polite">
      <span className="w-12 h-12 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center">
        <Icon name="bolt" fill className="text-[26px] animate-pulse" />
      </span>
      <p className="font-headline text-title-lg text-light-on-surface text-center">{GENERATION_STAGES[stage].label}</p>
      <div className="w-full max-w-[360px] h-2 rounded-full bg-light-surface-container overflow-hidden">
        <div className="h-full rounded-full bg-light-primary transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
      </div>
      <ol className="flex flex-col gap-1.5 w-full max-w-[360px]">
        {GENERATION_STAGES.map((s, i) => (
          <li key={s.label} className={cn("flex items-center gap-gutter-sm font-label text-label-md", i < stage ? "text-light-on-surface" : i === stage ? "text-light-on-surface" : "text-light-muted")}>
            <span
              className={cn(
                "w-5 h-5 rounded-full inline-flex items-center justify-center shrink-0",
                i < stage ? "bg-light-primary text-light-on-primary" : i === stage ? "bg-light-secondary text-light-on-secondary" : "bg-light-surface-container text-light-muted",
              )}
            >
              {i < stage ? <Icon name="check" className="text-[14px]" /> : i === stage ? <Spinner className="text-[12px]" /> : <span className="text-[11px]">{i + 1}</span>}
            </span>
            {s.label.replace("…", "")}
          </li>
        ))}
      </ol>
    </div>
  );
}

function StyleCardButton({ card, onPick }: { card: (typeof STYLE_CARDS)[number]; onPick: () => void }) {
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  // An error that fired before hydration never reaches onError — check once mounted.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, []);
  return (
    <button
      type="button"
      onClick={onPick}
      aria-label={`Pakai gaya ${card.tag} — ${card.subtitle}`}
      className={cn(
        "group relative aspect-[9/16] rounded-md overflow-hidden border border-light-outline bg-light-surface-container text-left hover:border-light-secondary transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary focus-visible:ring-offset-2",
        failed && `bg-gradient-to-br ${card.gradient}`,
      )}
    >
      {!failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img ref={imgRef} src={card.image} alt="" loading="lazy" onError={() => setFailed(true)} className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300" />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <Icon name="smart_display" className="text-[48px] text-light-secondary/20" />
        </span>
      )}
      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-light-surface/95 border border-light-outline text-light-on-surface font-label text-label-sm shadow-sm">{card.tag}</span>
      <span className="absolute inset-x-0 bottom-0 pt-10 p-gutter-md bg-gradient-to-t from-light-secondary via-light-secondary/90 to-transparent flex flex-col justify-end">
        <span className="font-headline text-title-md text-light-on-secondary tracking-tight">{card.title}</span>
        <span className="font-body text-body-sm text-light-surface-container">{card.subtitle}</span>
        <span className="mt-1.5 inline-flex items-center gap-1 font-label text-label-sm text-light-primary opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-state-change">
          Pakai gaya ini <Icon name="arrow_forward" className="text-[14px]" />
        </span>
      </span>
    </button>
  );
}
