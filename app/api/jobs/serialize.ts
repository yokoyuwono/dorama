/** Shared serializers for /api/jobs routes (server-only). */
import "server-only";
import type { RenderJob } from "@/lib/db/schema";
import { getDb } from "@/lib/db";
import { getAction } from "@/lib/pricing";
import { getStyle } from "@/lib/prompts";
import type { JobDetail, JobListItem, JobOutputs } from "@/components/project/types";

type In = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v ? v : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const iso = (d: Date | null | undefined) => (d ? new Date(d).toISOString() : null);

function outputsOf(job: RenderJob): JobOutputs {
  // Assets are only exposed once the job is completed (a failed + refunded job keeps nothing).
  if (job.status !== "completed") return {};
  const o = (job.outputUrls ?? {}) as In;
  return {
    videoUrl: str(o.videoUrl) ?? undefined,
    imageUrl: str(o.imageUrl) ?? undefined,
    posterUrl: str(o.posterUrl) ?? undefined,
    srtUrl: str(o.srtUrl) ?? undefined,
    caption: str(o.caption) ?? undefined,
    hashtags: Array.isArray(o.hashtags) ? (o.hashtags as unknown[]).filter((h): h is string => typeof h === "string") : undefined,
    durationSec: num(o.durationSec) ?? undefined,
  };
}

function queuePosition(job: RenderJob) {
  if (job.status !== "queued") return null;
  const row = getDb()
    .$client.prepare(`SELECT count(*) AS n FROM render_jobs WHERE status IN ('queued','processing') AND job_type != 'free_preview' AND created_at < ?`)
    .get(new Date(job.createdAt).getTime()) as { n: number };
  return row.n + 1;
}

export function serializeJob(job: RenderJob): JobDetail {
  const input = (job.inputData ?? {}) as In;
  const script = (job.scriptOutput ?? null) as JobDetail["script"];
  const style = getStyle(String(input.style ?? ""));
  return {
    id: job.id,
    status: job.status as JobDetail["status"],
    progressStep: job.progressStep,
    progressLabel: job.progressLabel,
    jobType: job.jobType,
    actionCode: job.actionCode,
    actionLabel: getAction(job.actionCode ?? "")?.label ?? job.jobType,
    creditsCharged: job.creditsCharged,
    refunded: job.refundedAt != null,
    errorMessage: job.errorMessage,
    parentId: job.parentId,
    input: {
      productName: str(input.productName) ?? "Produk",
      style: style.code,
      styleLabel: style.label,
      hook: str(input.hook) ?? str(script?.hook_text) ?? "",
      hookIndex: num(input.hookIndex),
      resolution: str(input.resolution),
      durationSec: num(input.durationSec),
      productImageUrl: str(input.productImageUrl),
      source: str(input.source),
    },
    script: script
      ? { hook_text: script.hook_text, voiceover_script: script.voiceover_script, caption: script.caption, hashtags: script.hashtags }
      : null,
    outputs: outputsOf(job),
    createdAt: iso(job.createdAt)!,
    startedAt: iso(job.startedAt),
    completedAt: iso(job.completedAt),
    retryCount: job.retryCount,
    queuePosition: queuePosition(job),
  };
}

export function serializeListItem(job: RenderJob): JobListItem {
  const input = (job.inputData ?? {}) as In;
  const out = outputsOf(job);
  return {
    id: job.id,
    status: job.status as JobListItem["status"],
    progressStep: job.progressStep,
    progressLabel: job.progressLabel,
    jobType: job.jobType,
    actionCode: job.actionCode,
    actionLabel: getAction(job.actionCode ?? "")?.label ?? job.jobType,
    creditsCharged: job.creditsCharged,
    refunded: job.refundedAt != null,
    createdAt: iso(job.createdAt)!,
    completedAt: iso(job.completedAt),
    parentId: job.parentId,
    productName: str(input.productName) ?? "Produk",
    thumbnailUrl: out.posterUrl ?? out.imageUrl ?? str(input.productImageUrl),
    durationSec: out.durationSec ?? null,
    hasVideo: Boolean(out.videoUrl),
  };
}
