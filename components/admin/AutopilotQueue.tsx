"use client";
import Link from "next/link";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { cn, formatDate, formatRupiah, timeAgo } from "@/lib/format";
import { getAction } from "@/lib/pricing";
import { getStyle } from "@/lib/prompts";
import type { AutopilotBatch, AutopilotJob } from "./types";

const STAGES = ["Skrip AI", "Foto Komposisi", "Render Video", "Audio & Subtitle"];

const STATUS: Record<AutopilotJob["status"], { tone: BadgeTone; label: string; icon: string }> = {
  queued: { tone: "neutral", label: "Antre", icon: "schedule" },
  processing: { tone: "info", label: "Diproses", icon: "autorenew" },
  completed: { tone: "success", label: "Selesai", icon: "check_circle" },
  failed: { tone: "error", label: "Gagal", icon: "error" },
};

export function isActive(j: AutopilotJob) {
  return j.status === "queued" || j.status === "processing";
}

function JobRow({ job }: { job: AutopilotJob }) {
  const s = STATUS[job.status] ?? STATUS.queued;
  const action = getAction(job.actionCode);
  const isImage = job.actionCode === "image_ad";
  const pct = job.status === "completed" ? 100 : job.status === "failed" ? 100 : Math.max(6, Math.round((job.progressStep / 4) * 100));
  const download = job.outputs.videoUrl ?? job.outputs.imageUrl;
  const thumb = job.outputs.posterUrl ?? job.outputs.imageUrl ?? job.productImageUrl;

  return (
    <li className="p-gutter-md flex flex-col sm:flex-row gap-gutter-md sm:items-center">
      <div className="flex items-center gap-gutter-sm flex-1 min-w-0">
        <div className="w-12 h-16 shrink-0 rounded-md overflow-hidden bg-light-surface-container border border-light-outline">
          {thumb ? (
            // eslint-disable-next-line @next/next/no-img-element -- local/R2 media URLs of unknown size
            <img src={thumb} alt="" className="w-full h-full object-cover" />
          ) : (
            <span className="w-full h-full inline-flex items-center justify-center text-light-muted">
              <Icon name="image" />
            </span>
          )}
        </div>
        <div className="flex flex-col gap-1 min-w-0 flex-1">
          <div className="flex items-center gap-gutter-xs flex-wrap">
            <span className="font-label text-label-lg text-light-on-surface truncate">{job.productName}</span>
            <Badge tone={s.tone} icon={s.icon}>
              {s.label}
            </Badge>
          </div>
          <span className="font-body text-body-sm text-light-muted truncate">
            {action?.label ?? job.actionCode}
            {action?.resolution ? ` · ${action.resolution}` : ""} · {getStyle(job.style).label}
          </span>
          {job.status === "failed" ? (
            <span className="font-body text-body-sm text-light-error">{job.errorMessage || "Render gagal."}</span>
          ) : (
            <div className="flex flex-col gap-1">
              <div
                className="h-1.5 rounded-full bg-light-surface-container overflow-hidden"
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Progres ${job.productName}`}
              >
                <div
                  className={cn("h-full rounded-full transition-[width] duration-500", job.status === "completed" ? "bg-emerald-deep" : "bg-light-primary")}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="font-body text-[12px] leading-4 text-light-muted">
                {job.status === "completed"
                  ? `Selesai ${job.completedAt ? timeAgo(job.completedAt) : ""}`
                  : job.status === "queued"
                    ? job.progressLabel || "Menunggu antrean"
                    : `Langkah ${Math.min(job.progressStep + 1, 4)}/4 · ${job.progressLabel || STAGES[Math.min(job.progressStep, 3)]}`}
              </span>
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-gutter-xs shrink-0 sm:justify-end">
        <Link
          href={`/project/${job.id}`}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-light-outline font-label text-label-md text-light-on-surface hover:bg-light-surface-card"
        >
          <Icon name="open_in_new" className="text-[16px]" />
          Proyek
        </Link>
        {job.status === "completed" && download ? (
          <a
            href={download}
            download
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-lime-hover"
          >
            <Icon name="download" className="text-[16px]" />
            {isImage ? "Foto" : "MP4"}
          </a>
        ) : null}
      </div>
    </li>
  );
}

export function BatchCard({ batch, defaultOpen }: { batch: AutopilotBatch; defaultOpen?: boolean }) {
  const done = batch.jobs.filter((j) => j.status === "completed").length;
  const failed = batch.jobs.filter((j) => j.status === "failed").length;
  const active = batch.jobs.some(isActive);
  return (
    <details open={defaultOpen} className="group bg-light-surface border border-light-outline rounded-lg overflow-hidden">
      <summary className="list-none cursor-pointer px-gutter-md py-gutter-sm bg-light-surface-card flex flex-wrap items-center justify-between gap-gutter-sm [&::-webkit-details-marker]:hidden">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <Icon name="expand_more" className="text-[20px] text-light-muted transition-transform group-open:rotate-180" />
          <div className="flex flex-col min-w-0">
            <span className="font-label text-label-lg text-light-on-surface">
              Batch {batch.batchId.slice(0, 8).toUpperCase()} · {batch.jobs.length} produk
            </span>
            <span className="font-body text-body-sm text-light-muted">
              {formatDate(batch.createdAt, true)} · estimasi biaya API {formatRupiah(batch.estCostIdr)}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-gutter-xs">
          {active ? (
            <Badge tone="info" icon="autorenew">
              Berjalan
            </Badge>
          ) : null}
          <Badge tone="success">{done} selesai</Badge>
          {failed ? <Badge tone="error">{failed} gagal</Badge> : null}
        </div>
      </summary>
      <ul className="divide-y divide-light-outline">
        {batch.jobs.map((j) => (
          <JobRow key={j.id} job={j} />
        ))}
      </ul>
    </details>
  );
}
