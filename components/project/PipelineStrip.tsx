import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/format";
import type { JobStatus } from "./types";

type StepState = "done" | "active" | "pending" | "failed";

/** Compact pipeline strip (Skrip AI → Foto Komposisi → Render Video → Audio & Subtitle). */
export function PipelineStrip({ stages, status, step }: { stages: readonly string[]; status: JobStatus; step: number }) {
  const stateOf = (i: number): StepState => {
    if (status === "completed") return "done";
    if (i < step) return "done";
    if (i === Math.min(step, stages.length - 1)) return status === "failed" ? "failed" : status === "queued" && step === 0 ? "pending" : "active";
    return "pending";
  };
  return (
    <ol className={cn("grid gap-gutter-sm", stages.length === 4 ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-2")} aria-label="Tahapan render">
      {stages.map((label, i) => {
        const st = stateOf(i);
        return (
          <li
            key={label}
            aria-current={st === "active" ? "step" : undefined}
            className={cn(
              "border rounded-md px-gutter-md py-2.5 flex items-center gap-gutter-sm transition-colors duration-state-change",
              st === "active" ? "bg-light-surface border-light-outline-strong shadow-sm" : "bg-light-surface-card border-light-outline",
              st === "failed" && "bg-red-50 border-red-200",
            )}
          >
            <span
              className={cn(
                "w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0",
                st === "done" && "bg-lime-soft text-light-on-primary-container",
                st === "active" && "bg-light-primary text-light-on-primary",
                st === "pending" && "bg-light-surface-container text-light-muted",
                st === "failed" && "bg-light-error text-light-on-error",
              )}
            >
              {st === "done" ? (
                <Icon name="check" className="text-body-md" />
              ) : st === "active" ? (
                <Spinner className="text-[14px]" />
              ) : st === "failed" ? (
                <Icon name="close" className="text-body-md" />
              ) : (
                <span className="font-label text-label-sm tabular-nums">{i + 1}</span>
              )}
            </span>
            <span className={cn("font-label text-label-md", st === "pending" ? "text-light-muted" : "text-light-on-surface")}>
              {i + 1}. {label}
              <span className="sr-only">
                {st === "done" ? " — selesai" : st === "active" ? " — sedang berjalan" : st === "failed" ? " — gagal" : " — menunggu"}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
