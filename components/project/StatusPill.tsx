import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/format";
import type { JobStatus } from "./types";

/** Header status pill (Stitch: "Render Selesai • 100%"). */
export function StatusPill({ status, pct, retrying }: { status: JobStatus; pct: number; retrying?: boolean }) {
  const map: Record<JobStatus, { cls: string; icon: string; text: string }> = {
    queued: { cls: "bg-sky-50 text-sky-700 border-sky-200", icon: "schedule", text: "Dalam Antrean" },
    processing: {
      cls: "bg-amber-50 text-amber-700 border-amber-200",
      icon: retrying ? "refresh" : "progress_activity",
      text: `${retrying ? "Mencoba Ulang" : "Merender"} • ${pct}%`,
    },
    completed: { cls: "bg-lime-soft text-light-on-primary-container border-lime-hover/40", icon: "check_circle", text: "Render Selesai • 100%" },
    failed: { cls: "bg-red-50 text-light-error border-red-200", icon: "error", text: "Render Gagal" },
  };
  const m = map[status];
  return (
    <span className={cn("inline-flex items-center gap-gutter-xs px-3 py-1 rounded-full border font-label text-label-sm tabular-nums", m.cls)}>
      <Icon name={m.icon} className={cn("text-body-md", status === "processing" && !retrying && "animate-spin")} />
      {m.text}
    </span>
  );
}
