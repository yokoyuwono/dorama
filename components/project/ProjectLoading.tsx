"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/format";
import { estimateTotalSec, isImageJob, modeLabel } from "./meta";
import type { JobDetail } from "./types";

/** Loading state: progress, ETA, queue / auto-retry notices, product thumbnail + chosen hook. */
export function ProjectLoading({
  job,
  stages,
  pct,
  mockMode,
  totalSec,
  footnote = "Boleh tutup halaman ini, hasilnya tersimpan di Proyek Saya.",
}: {
  job: JobDetail;
  stages: readonly string[];
  pct: number;
  mockMode: boolean;
  /** overrides the ETA estimate (demo walkthrough) */
  totalSec?: number;
  footnote?: ReactNode;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const started = new Date(job.startedAt ?? job.createdAt).getTime();
  const elapsed = Math.max(0, Math.round((now - started) / 1000));
  const total = totalSec ?? estimateTotalSec(job.actionCode, mockMode);
  const remaining = total - elapsed;
  const eta = job.status === "queued" && !job.startedAt ? "Menunggu giliran…" : remaining > 5 ? `± ${remaining} detik lagi` : "Hampir selesai…";
  const stageLabel = stages[Math.min(job.progressStep, stages.length - 1)];
  const image = isImageJob(job);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg lg:gap-gutter-xl items-start">
      {/* Left: 9:16 frame with the product while rendering */}
      <div className="lg:col-span-5 order-2 lg:order-1">
        <Card tone="muted" className="p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface">{image ? "Foto Iklan 9:16" : "Video Final 9:16 (MP4)"}</span>
            <span className="px-2.5 py-0.5 rounded-full bg-light-surface border border-light-outline text-light-muted font-label text-label-sm">
              {job.input.resolution ?? "9:16"}
            </span>
          </div>
          <div className="relative aspect-[9/16] w-full max-w-[300px] mx-auto rounded-md overflow-hidden border border-light-outline bg-light-surface-container">
            {job.input.productImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={job.input.productImageUrl} alt={`Foto produk ${job.input.productName}`} className="absolute inset-0 w-full h-full object-cover blur-[2px] scale-105 opacity-70" />
            ) : null}
            <div className="absolute inset-0 skeleton opacity-60" aria-hidden="true" />
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-gutter-sm p-gutter-md text-center">
              <span className="w-14 h-14 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center shadow-lg">
                <Spinner className="text-[26px]" />
              </span>
              <span className="px-3 py-1 rounded-full bg-light-secondary/90 text-light-on-secondary font-label text-label-sm">{stageLabel}…</span>
            </div>
            {job.input.hook ? (
              <div className="absolute inset-x-3 bottom-3 p-2.5 rounded bg-light-secondary text-light-on-secondary opacity-95">
                <p className="font-label text-label-sm text-center text-balance">“{job.input.hook}”</p>
              </div>
            ) : null}
          </div>
        </Card>
      </div>

      {/* Right: progress details */}
      <div className="lg:col-span-7 order-1 lg:order-2 flex flex-col gap-gutter-md">
        <Card className="p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-start justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                {job.status === "queued" && !job.startedAt ? "Video kamu masuk antrean render" : `Tahap ${Math.min(job.progressStep + 1, stages.length)} dari ${stages.length}: ${stageLabel}`}
              </h2>
              <p className="font-body text-body-sm text-light-muted">{job.progressLabel ?? "Menyiapkan…"}</p>
            </div>
            <span className="font-headline text-headline-md text-light-on-surface tabular-nums">{pct}%</span>
          </div>

          <div
            role="progressbar"
            aria-label="Progres render"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            className="h-2.5 rounded-full bg-light-surface-container overflow-hidden"
          >
            <div className="h-full rounded-full bg-light-primary transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
          </div>

          <dl className="grid grid-cols-3 gap-gutter-sm">
            {[
              { k: "Estimasi", v: eta, icon: "timer" },
              { k: "Berjalan", v: `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`, icon: "hourglass_top" },
              { k: "Mode", v: modeLabel(job.actionCode), icon: "tune" },
            ].map((x) => (
              <div key={x.k} className="rounded-md bg-light-surface-card border border-light-outline px-3 py-2 flex flex-col gap-0.5 min-w-0">
                <dt className="flex items-center gap-1 font-label text-label-sm text-light-muted">
                  <Icon name={x.icon} className="text-[14px]" />
                  {x.k}
                </dt>
                <dd className="font-label text-label-md text-light-on-surface tabular-nums truncate">{x.v}</dd>
              </div>
            ))}
          </dl>

          {job.queuePosition && job.queuePosition > 1 ? (
            <Notice tone="info" icon="groups">
              Antrean ke-{job.queuePosition}. Render dimulai otomatis begitu giliranmu tiba.
            </Notice>
          ) : null}
          {job.retryCount > 0 ? (
            <Notice tone="warning" icon="refresh">
              Koneksi ke server AI sempat terputus — sistem sedang mencoba ulang otomatis (1x). Kreditmu aman: kalau tetap gagal, kredit dikembalikan
              otomatis.
            </Notice>
          ) : null}
        </Card>

        {job.input.hook ? (
          <Card tone="muted" className="p-gutter-lg flex flex-col gap-gutter-sm">
            <span className="font-label text-label-sm text-light-muted uppercase tracking-wide">Hook terpilih</span>
            <p className="font-headline text-title-md text-light-on-surface text-pretty">“{job.input.hook}”</p>
            <span className="font-body text-body-sm text-light-muted">
              {job.input.productName} • Gaya {job.input.styleLabel}
            </span>
          </Card>
        ) : null}

        <div className="flex items-start gap-gutter-sm px-1 font-body text-body-sm text-light-muted">
          <Icon name="info" className="text-body-lg shrink-0" />
          <p>{footnote}</p>
        </div>
      </div>
    </div>
  );
}

function Notice({ tone, icon, children }: { tone: "info" | "warning"; icon: string; children: ReactNode }) {
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-gutter-sm rounded-md border px-gutter-md py-2.5 font-body text-body-sm",
        tone === "info" ? "bg-sky-50 border-sky-200 text-sky-800" : "bg-amber-50 border-amber-200 text-amber-800",
      )}
    >
      <Icon name={icon} className="text-body-lg shrink-0 mt-px" />
      <p>{children}</p>
    </div>
  );
}
