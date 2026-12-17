/** Labels, tones and estimates shared by the project pages (client-safe). */
import type { BadgeTone } from "@/components/ui/Badge";
import type { JobStatus } from "./types";

export const VIDEO_STAGES = ["Skrip AI", "Foto Komposisi", "Render Video", "Audio & Subtitle"] as const;
export const IMAGE_STAGES = ["Skrip AI", "Foto Iklan"] as const;

export function isImageJob(job: { jobType: string; actionCode: string | null }) {
  return job.jobType === "image_pack" || job.actionCode === "image_ad";
}

export function stagesFor(job: { jobType: string; actionCode: string | null }): readonly string[] {
  return isImageJob(job) ? IMAGE_STAGES : VIDEO_STAGES;
}

export const STATUS_META: Record<JobStatus, { label: string; tone: BadgeTone; icon: string }> = {
  queued: { label: "Dalam Antrean", tone: "info", icon: "schedule" },
  processing: { label: "Sedang Dirender", tone: "warning", icon: "autorenew" },
  completed: { label: "Selesai", tone: "lime", icon: "check_circle" },
  failed: { label: "Gagal", tone: "error", icon: "error" },
};

/** Rough end-to-end estimate in seconds (real APIs vs local mock). */
export function estimateTotalSec(actionCode: string | null, mock: boolean) {
  const real: Record<string, number> = { image_ad: 40, video_hemat_5: 75, video_hemat_10: 100, video_pro_10: 180 };
  const local: Record<string, number> = { image_ad: 8, video_hemat_5: 18, video_hemat_10: 25, video_pro_10: 30 };
  return (mock ? local : real)[actionCode ?? ""] ?? (mock ? 25 : 120);
}

/** Overall progress (0..100) for the bar: mid-point of the active stage. */
export function progressPct(status: JobStatus, step: number, stageCount: number) {
  if (status === "completed") return 100;
  if (status === "queued" && step === 0) return 3;
  const s = Math.min(step, stageCount - 1);
  return Math.round(((s + 0.5) / stageCount) * 100);
}

export function modeLabel(actionCode: string | null) {
  if (actionCode === "video_pro_10") return "Pro (Kling, 1080p)";
  if (actionCode?.startsWith("video_hemat")) return "Hemat (MiniMax, 768p)";
  if (actionCode === "image_ad") return "Foto Iklan (Nano Banana)";
  return "—";
}

export function formatDuration(sec: number | null | undefined) {
  if (!sec || !Number.isFinite(sec)) return "—";
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export const SUPPORT_WA_URL =
  "https://wa.me/6281200000000?text=" + encodeURIComponent("Halo tim KilatAds, render video saya gagal. ID proyek: ");
