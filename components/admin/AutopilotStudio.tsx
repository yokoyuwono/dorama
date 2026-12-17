"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { useSession } from "@/components/providers/SessionProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { api, ApiError } from "@/lib/api-client";
import { cn, formatRupiah } from "@/lib/format";
import { PRICING, getAction } from "@/lib/pricing";
import { PROMPTS } from "@/lib/prompts";
import { BatchCard, isActive } from "./AutopilotQueue";
import { CSV_TEMPLATE, csvToObjects } from "./csv";
import { AUTOPILOT_ACTIONS, AUTOPILOT_MAX_ITEMS, type AutopilotAction, type AutopilotResponse } from "./types";

type Row = {
  key: string;
  file: File | null;
  previewUrl: string | null;
  productName: string;
  benefits: string;
  audience: string;
  style: string;
  action: AutopilotAction;
};

const MAX_MB = PRICING.freePreview.maxUploadMb;
const IMAGE_TYPES = ["image/jpeg", "image/png"];

let keySeq = 0;
const newRow = (partial: Partial<Row> = {}): Row => ({
  key: `row-${++keySeq}`,
  file: null,
  previewUrl: null,
  productName: "",
  benefits: "",
  audience: "",
  style: PROMPTS.styles[0].code,
  action: "video_hemat_5",
  ...partial,
});

function rowErrors(r: Row) {
  const e: Partial<Record<keyof Row, string>> = {};
  if (!r.file) e.file = "Pilih foto produk.";
  if (r.productName.trim().length < 2) e.productName = "Min. 2 karakter.";
  if (r.benefits.trim().length < 3) e.benefits = "Min. 3 karakter.";
  if (r.audience.trim().length < 2) e.audience = "Min. 2 karakter.";
  return e;
}

function fileProblem(f: File) {
  if (!IMAGE_TYPES.includes(f.type)) return "Foto harus JPG atau PNG.";
  if (f.size > MAX_MB * 1024 * 1024) return `Foto maksimal ${MAX_MB} MB.`;
  return null;
}

export function AutopilotStudio() {
  const { user, loading } = useSession();

  if (loading)
    return (
      <div className="flex-1 flex items-center justify-center py-section text-light-muted" aria-busy="true">
        <Spinner className="text-[28px]" />
      </div>
    );

  if (!user || user.role !== "admin") {
    const loggedOut = !user;
    return (
      <section className="flex-1 flex items-center justify-center px-gutter-md py-section bg-light-surface-card">
        <div className="max-w-[440px] w-full bg-light-surface border border-light-outline rounded-xl p-gutter-xl shadow-sm flex flex-col items-center text-center gap-gutter-md">
          <span className="w-12 h-12 rounded-full bg-light-surface-container text-light-on-surface-container inline-flex items-center justify-center">
            <Icon name={loggedOut ? "lock" : "block"} className="text-[26px]" />
          </span>
          <div className="flex flex-col gap-1">
            {!loggedOut ? <span className="font-label text-label-sm text-light-error">403 · Akses ditolak</span> : null}
            <h1 className="font-headline text-headline-md text-light-on-surface">{loggedOut ? "Khusus Admin" : "Halaman ini khusus admin"}</h1>
            <p className="font-body text-body-md text-light-muted">
              {loggedOut
                ? "Masuk dengan akun admin untuk membuka antrean batch Autopilot."
                : "Akun kamu tidak punya akses ke Admin Autopilot. Hubungi pemilik workspace jika ini keliru."}
            </p>
          </div>
          {loggedOut ? (
            <ButtonLink href="/masuk?next=/admin/autopilot" size="lg" iconRight="arrow_forward" className="w-full">
              Masuk sebagai Admin
            </ButtonLink>
          ) : (
            <ButtonLink href="/" variant="outline" size="lg" className="w-full">
              Kembali ke Beranda
            </ButtonLink>
          )}
        </div>
      </section>
    );
  }

  return <AutopilotWorkspace />;
}

function AutopilotWorkspace() {
  const toast = useToast();
  const [rows, setRows] = useState<Row[]>(() => [newRow()]);
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [csvNotes, setCsvNotes] = useState<string[]>([]);
  const [queue, setQueue] = useState<AutopilotResponse | null>(null);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const csvRef = useRef<HTMLInputElement>(null);
  const csvImagesRef = useRef<HTMLInputElement>(null);
  const urlsRef = useRef<Set<string>>(new Set());

  // Revoke every object URL on unmount.
  useEffect(() => {
    const urls = urlsRef.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const makePreview = (f: File) => {
    const u = URL.createObjectURL(f);
    urlsRef.current.add(u);
    return u;
  };
  const dropPreview = (u: string | null) => {
    if (u && urlsRef.current.has(u)) {
      URL.revokeObjectURL(u);
      urlsRef.current.delete(u);
    }
  };

  // Load + poll the queue (every 2 s while anything is queued/processing).
  useEffect(() => {
    let alive = true;
    api<AutopilotResponse>("/api/admin/autopilot")
      .then((r) => {
        if (!alive) return;
        setQueue(r);
        setQueueError(null);
      })
      .catch((e) => alive && setQueueError(e instanceof ApiError ? e.message : "Gagal memuat antrean."));
    return () => {
      alive = false;
    };
  }, [tick]);
  const anyActive = !!queue?.batches.some((b) => b.jobs.some(isActive));
  useEffect(() => {
    if (!anyActive) return;
    const t = setTimeout(() => setTick((n) => n + 1), 2000);
    return () => clearTimeout(t);
  }, [anyActive, queue]);
  const refreshQueue = useCallback(() => setTick((n) => n + 1), []);

  const update = (key: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const setFile = (row: Row, f: File | null) => {
    if (f) {
      const p = fileProblem(f);
      if (p) {
        toast({ tone: "error", title: p, description: f.name });
        return;
      }
    }
    dropPreview(row.previewUrl);
    update(row.key, { file: f, previewUrl: f ? makePreview(f) : null });
  };

  const removeRow = (row: Row) => {
    dropPreview(row.previewUrl);
    setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.key !== row.key) : [newRow()]));
  };

  const estCost = rows.reduce((s, r) => s + (getAction(r.action)?.estCostIdr ?? 0), 0);
  const creditsEquivalent = rows.reduce((s, r) => s + (getAction(r.action)?.credits ?? 0), 0);

  const importCsv = async () => {
    const csvFile = csvRef.current?.files?.[0];
    if (!csvFile) {
      toast({ tone: "error", title: "Pilih file CSV dulu." });
      return;
    }
    const images = Array.from(csvImagesRef.current?.files ?? []);
    const byName = new Map(images.map((f) => [f.name.toLowerCase(), f]));
    const objs = csvToObjects(await csvFile.text());
    const notes: string[] = [];
    if (!objs.length) {
      toast({ tone: "error", title: "CSV kosong atau header tidak dikenali." });
      return;
    }
    if (objs.length > AUTOPILOT_MAX_ITEMS) notes.push(`CSV berisi ${objs.length} baris — hanya ${AUTOPILOT_MAX_ITEMS} pertama yang diambil.`);
    const findStyle = (v: string) =>
      PROMPTS.styles.find((s) => s.code === v.toLowerCase() || s.label.toLowerCase() === v.toLowerCase())?.code ?? null;
    const imported = objs.slice(0, AUTOPILOT_MAX_ITEMS).map((o, i) => {
      const n = i + 1;
      const style = findStyle(o.style ?? "");
      if (o.style && !style) notes.push(`Baris ${n}: gaya "${o.style}" tidak dikenal → ${PROMPTS.styles[0].label}.`);
      const action = (AUTOPILOT_ACTIONS as readonly string[]).includes(o.action ?? "") ? (o.action as AutopilotAction) : "video_hemat_5";
      if (o.action && action !== o.action) notes.push(`Baris ${n}: action "${o.action}" tidak dikenal → video_hemat_5.`);
      const fname = (o.image_file ?? "").split(/[\\/]/).pop()?.toLowerCase() ?? "";
      let file = fname ? byName.get(fname) ?? null : null;
      if (fname && !file) notes.push(`Baris ${n}: foto "${o.image_file}" tidak ada di file yang dipilih.`);
      if (file && fileProblem(file)) {
        notes.push(`Baris ${n}: ${fileProblem(file)} (${file.name})`);
        file = null;
      }
      return newRow({
        productName: o.product_name ?? "",
        benefits: o.benefits ?? "",
        audience: o.audience ?? "",
        style: style ?? PROMPTS.styles[0].code,
        action,
        file,
        previewUrl: file ? makePreview(file) : null,
      });
    });
    rows.forEach((r) => dropPreview(r.previewUrl));
    setRows(imported);
    setCsvNotes(notes);
    setTouched(false);
    toast({ tone: "success", title: `${imported.length} produk diimpor dari CSV`, description: notes.length ? "Cek catatan di bawah form." : undefined });
  };

  const submit = async () => {
    setTouched(true);
    setFormError(null);
    const invalid = rows.findIndex((r) => Object.keys(rowErrors(r)).length > 0);
    if (invalid >= 0) {
      setFormError(`Lengkapi data produk #${invalid + 1} dulu.`);
      document.getElementById(rows[invalid].key)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const fd = new FormData();
    fd.set(
      "items",
      JSON.stringify(
        rows.map((r) => ({
          productName: r.productName.trim(),
          benefits: r.benefits.trim(),
          audience: r.audience.trim(),
          style: r.style,
          action: r.action,
        })),
      ),
    );
    rows.forEach((r, i) => fd.set(`photo_${i}`, r.file!));
    setSubmitting(true);
    try {
      const res = await api<{ batchId: string; jobIds: string[] }>("/api/admin/autopilot", { form: fd });
      toast({ tone: "success", title: `Batch ${res.batchId.slice(0, 8).toUpperCase()} masuk antrean`, description: `${res.jobIds.length} job render dibuat.` });
      rows.forEach((r) => dropPreview(r.previewUrl));
      setRows([newRow()]);
      setCsvNotes([]);
      setTouched(false);
      if (csvRef.current) csvRef.current.value = "";
      if (csvImagesRef.current) csvImagesRef.current.value = "";
      refreshQueue();
      document.getElementById("antrean")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Gagal mengirim batch. Coba lagi.");
    } finally {
      setSubmitting(false);
    }
  };

  const templateHref = `data:text/csv;charset=utf-8,${encodeURIComponent(CSV_TEMPLATE)}`;
  const batches = queue?.batches ?? [];

  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pt-gutter-lg pb-gutter-xl flex flex-col gap-gutter-lg">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-sm">
        <div className="flex flex-col gap-1">
          <span className="self-start inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-secondary text-light-on-secondary font-label text-label-sm">
            <Icon name="admin_panel_settings" className="text-[14px]" />
            Admin
          </span>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">Autopilot Batch Render</h1>
          <p className="font-body text-body-md text-light-muted">
            Antrekan hingga {AUTOPILOT_MAX_ITEMS} produk sekaligus. Job admin tidak memotong kredit, tapi tetap memakai biaya API sungguhan.
          </p>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-gutter-lg items-start">
        {/* Form */}
        <div className="flex flex-col gap-gutter-md">
          {rows.map((r, i) => {
            const errs = touched ? rowErrors(r) : {};
            return (
              <article key={r.key} id={r.key} className="bg-light-surface border border-light-outline rounded-lg p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <h2 className="font-headline text-title-md text-light-on-surface">Produk #{i + 1}</h2>
                  <Button variant="ghost" size="sm" icon="delete" onClick={() => removeRow(r)} aria-label={`Hapus produk #${i + 1}`}>
                    {rows.length > 1 ? "Hapus" : "Kosongkan"}
                  </Button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[120px_minmax(0,1fr)] gap-gutter-md">
                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">
                      Foto <span className="text-light-error">*</span>
                    </span>
                    <label
                      className={cn(
                        "relative aspect-[3/4] w-full max-w-[160px] rounded-md border-2 border-dashed overflow-hidden cursor-pointer flex items-center justify-center bg-light-surface-card hover:border-light-outline-strong transition-colors duration-state-change focus-within:ring-2 focus-within:ring-light-secondary",
                        errs.file ? "border-light-error" : "border-light-outline",
                      )}
                    >
                      {r.previewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- blob preview
                        <img src={r.previewUrl} alt={`Foto ${r.productName || `produk #${i + 1}`}`} className="absolute inset-0 w-full h-full object-cover" />
                      ) : (
                        <span className="flex flex-col items-center gap-1 text-light-muted px-2 text-center">
                          <Icon name="add_photo_alternate" className="text-[26px]" />
                          <span className="font-label text-label-sm">JPG/PNG ≤{MAX_MB}MB</span>
                        </span>
                      )}
                      <input
                        type="file"
                        accept="image/jpeg,image/png"
                        className="sr-only"
                        aria-label={`Foto produk #${i + 1}`}
                        onChange={(e) => setFile(r, e.target.files?.[0] ?? null)}
                      />
                    </label>
                    {errs.file ? <span className="font-body text-body-sm text-light-error">{errs.file}</span> : null}
                    {r.file ? <span className="font-body text-[11px] leading-4 text-light-muted truncate max-w-[160px]">{r.file.name}</span> : null}
                  </div>
                  <div className="flex flex-col gap-gutter-sm">
                    <Field label="Nama Produk" htmlFor={`${r.key}-name`} required error={errs.productName}>
                      <Input id={`${r.key}-name`} value={r.productName} maxLength={80} onChange={(e) => update(r.key, { productName: e.target.value })} placeholder="Serum Glowing Vit C" />
                    </Field>
                    <Field label="Keunggulan Utama" htmlFor={`${r.key}-benefits`} required error={errs.benefits}>
                      <Textarea id={`${r.key}-benefits`} rows={2} maxLength={400} value={r.benefits} onChange={(e) => update(r.key, { benefits: e.target.value })} placeholder="Mencerahkan kulit kusam, ringan, cepat meresap" />
                    </Field>
                    <Field label="Target Audiens" htmlFor={`${r.key}-aud`} required error={errs.audience}>
                      <Input id={`${r.key}-aud`} value={r.audience} maxLength={160} onChange={(e) => update(r.key, { audience: e.target.value })} placeholder="Wanita 20–35 tahun" />
                    </Field>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                      <Field label="Gaya Iklan" htmlFor={`${r.key}-style`}>
                        <Select id={`${r.key}-style`} value={r.style} onChange={(e) => update(r.key, { style: e.target.value })}>
                          {PROMPTS.styles.map((s) => (
                            <option key={s.code} value={s.code}>
                              {s.label}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Output" htmlFor={`${r.key}-action`} hint={`Est. biaya API ${formatRupiah(getAction(r.action)?.estCostIdr ?? 0)}`}>
                        <Select id={`${r.key}-action`} value={r.action} onChange={(e) => update(r.key, { action: e.target.value as AutopilotAction })}>
                          {AUTOPILOT_ACTIONS.map((a) => {
                            const act = getAction(a);
                            return (
                              <option key={a} value={a}>
                                {act?.label}
                                {act?.resolution ? ` (${act.resolution})` : ""}
                              </option>
                            );
                          })}
                        </Select>
                      </Field>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}

          <Button
            variant="outline"
            icon="add"
            disabled={rows.length >= AUTOPILOT_MAX_ITEMS}
            onClick={() => setRows((rs) => (rs.length < AUTOPILOT_MAX_ITEMS ? [...rs, newRow()] : rs))}
            className="self-start"
          >
            Tambah Produk ({rows.length}/{AUTOPILOT_MAX_ITEMS})
          </Button>

          {csvNotes.length ? (
            <ul className="rounded-md border border-amber-200 bg-amber-50 p-gutter-sm flex flex-col gap-1">
              {csvNotes.map((n) => (
                <li key={n} className="font-body text-body-sm text-amber-700 flex items-start gap-1">
                  <Icon name="warning" className="text-[16px] mt-0.5" />
                  {n}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {/* Sidebar: summary + CSV */}
        <aside className="flex flex-col gap-gutter-md lg:sticky lg:top-24">
          <div className="bg-light-surface border-2 border-lime-hover rounded-lg p-gutter-lg flex flex-col gap-gutter-sm shadow-sm">
            <span className="font-label text-label-md text-light-muted">Ringkasan Batch</span>
            <div className="flex items-baseline justify-between">
              <span className="font-body text-body-md text-light-muted">Produk</span>
              <span className="font-headline text-title-lg tabular-nums">{rows.length}</span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-body text-body-md text-light-muted">Estimasi biaya API</span>
              <span className="font-headline text-title-lg tabular-nums">{formatRupiah(estCost)}</span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-body text-body-md text-light-muted">Kredit dipotong</span>
              <span className="font-label text-label-lg tabular-nums">
                0 <span className="text-light-muted line-through">({creditsEquivalent})</span>
              </span>
            </div>
            <p className="font-body text-body-sm text-light-muted">
              Job admin gratis kredit, tapi tetap memanggil Gemini, fal.ai & TTS sungguhan (di mode mock: simulasi lokal).
            </p>
            {formError ? (
              <p role="alert" className="inline-flex items-start gap-1 font-body text-body-sm text-light-error">
                <Icon name="error" className="text-[15px] mt-0.5" />
                {formError}
              </p>
            ) : null}
            <Button size="lg" icon="rocket_launch" loading={submitting} onClick={submit} className="w-full">
              Jalankan Batch ({rows.length})
            </Button>
          </div>

          <div className="bg-light-surface-card border border-light-outline rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <span className="font-headline text-title-md text-light-on-surface">Impor CSV</span>
              <a href={templateHref} download="autopilot-template.csv" className="font-label text-label-sm text-light-on-surface underline underline-offset-2">
                Unduh template
              </a>
            </div>
            <p className="font-body text-body-sm text-light-muted">
              Kolom: <code className="font-label">product_name, benefits, audience, style, action, image_file</code>. Pilih juga file fotonya — dicocokkan lewat nama file.
            </p>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">1. File CSV</span>
              <input ref={csvRef} type="file" accept=".csv,text/csv" className="font-body text-body-sm file:mr-2 file:rounded-full file:border-0 file:bg-light-secondary file:text-light-on-secondary file:px-3 file:py-1.5 file:font-label" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">2. Foto produk (boleh banyak)</span>
              <input ref={csvImagesRef} type="file" multiple accept="image/jpeg,image/png" className="font-body text-body-sm file:mr-2 file:rounded-full file:border-0 file:bg-light-surface-container file:text-light-on-surface file:px-3 file:py-1.5 file:font-label" />
            </label>
            <Button variant="dark" icon="upload_file" onClick={importCsv}>
              Impor ke Form
            </Button>
          </div>
        </aside>
      </div>

      {/* Queue */}
      <div id="antrean" className="flex flex-col gap-gutter-md scroll-mt-24">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <h2 className="font-headline text-title-lg text-light-on-surface">Antrean & Riwayat Batch</h2>
            {anyActive ? (
              <Badge tone="info" icon="autorenew">
                Live · tiap 2 dtk
              </Badge>
            ) : null}
          </div>
          <Button variant="ghost" size="sm" icon="refresh" onClick={refreshQueue}>
            Muat ulang
          </Button>
        </div>
        {queueError && !queue ? (
          <p className="font-body text-body-md text-light-error">{queueError}</p>
        ) : !queue ? (
          <div className="h-32 rounded-lg bg-light-surface-container animate-pulse" aria-busy="true" />
        ) : batches.length === 0 ? (
          <div className="rounded-lg border border-dashed border-light-outline p-gutter-xl flex flex-col items-center text-center gap-gutter-sm">
            <Icon name="smart_toy" className="text-[32px] text-light-muted" />
            <p className="font-body text-body-md text-light-muted">Belum ada batch. Isi produk di atas lalu klik Jalankan Batch.</p>
          </div>
        ) : (
          batches.map((b, i) => <BatchCard key={b.batchId} batch={b} defaultOpen={i === 0 || b.jobs.some(isActive)} />)
        )}
      </div>
    </section>
  );
}
