"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { useSession } from "@/components/providers/SessionProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { PipelineStrip } from "./PipelineStrip";
import { StatusPill } from "./StatusPill";
import { ProjectLoading } from "./ProjectLoading";
import { ProjectResult } from "./ProjectResult";
import { ProjectFailed } from "./ProjectFailed";
import { isImageJob, progressPct, stagesFor } from "./meta";
import type { JobDetail } from "./types";

const POLL_MS = 2000;

type LoadError = { status: number; message: string };

/** /project/[id] — polls GET /api/jobs/:id every 2 s and renders Loading / Selesai / Gagal. */
export function ProjectView({ id }: { id: string }) {
  const router = useRouter();
  const { user, refresh, mockMode } = useSession();
  const toast = useToast();
  const [job, setJob] = useState<JobDetail | null>(null);
  const [error, setError] = useState<LoadError | null>(null);
  const [rerendering, setRerendering] = useState<"retry" | "fail" | null>(null);
  const [needCredits, setNeedCredits] = useState<{ required: number; balance: number } | null>(null);
  const refreshedFor = useRef<string | null>(null);

  // Poll until completed / failed. Re-runs when the signed-in user changes (e.g. after logging in).
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      try {
        const j = await api<JobDetail>(`/api/jobs/${encodeURIComponent(id)}`);
        if (cancelled) return;
        setJob(j);
        setError(null);
        if (j.status === "completed" || j.status === "failed") return;
      } catch (e) {
        if (cancelled) return;
        if (e instanceof ApiError && [401, 403, 404].includes(e.status)) {
          setError({ status: e.status, message: e.message });
          return;
        }
        // transient network error: keep polling
      }
      timer = setTimeout(tick, POLL_MS);
    };
    tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [id, user?.id]);

  // Refresh the credit pill once when the job reaches a final state (charge shown / refund applied).
  useEffect(() => {
    if (!job || (job.status !== "completed" && job.status !== "failed")) return;
    if (refreshedFor.current === job.id) return;
    refreshedFor.current = job.id;
    refresh();
    if (job.status === "failed" && job.refunded && job.creditsCharged > 0) {
      toast({ tone: "info", title: "Kredit dikembalikan", description: `${job.creditsCharged} kredit sudah masuk lagi ke saldomu.` });
    }
  }, [job, refresh, toast]);

  const rerender = useCallback(
    async (mode: "retry" | "fail") => {
      if (!job?.parentId || !job.actionCode) return;
      setRerendering(mode);
      setNeedCredits(null);
      try {
        const r = await api<{ jobId: string }>("/api/jobs/create", {
          body: {
            previewId: job.parentId,
            action: job.actionCode,
            hookIndex: job.input.hookIndex ?? undefined,
            simulateFailure: mode === "fail" ? true : undefined,
          },
        });
        await refresh();
        toast({ tone: "success", title: mode === "fail" ? "Simulasi gagal dimulai" : "Render baru dimulai", description: "Kredit dipotong, video masuk antrean." });
        router.push(`/project/${r.jobId}`);
      } catch (e) {
        if (e instanceof ApiError && e.status === 402) {
          setNeedCredits({ required: Number(e.data.required ?? 0), balance: Number(e.data.balance ?? 0) });
          toast({ tone: "error", title: "Kredit tidak cukup", description: e.message });
        } else if (e instanceof ApiError && e.status === 401) {
          router.push(`/masuk?next=${encodeURIComponent(`/project/${id}`)}`);
        } else {
          toast({ tone: "error", title: "Gagal memulai render", description: e instanceof Error ? e.message : "Coba lagi sebentar lagi." });
        }
      } finally {
        setRerendering(null);
      }
    },
    [job, refresh, router, toast, id],
  );

  if (error) return <AccessState error={error} id={id} />;
  if (!job) return <InitialSkeleton />;

  const stages = stagesFor(job);
  const pct = progressPct(job.status, job.progressStep, stages.length);
  const image = isImageJob(job);
  const inFlight = job.status === "queued" || job.status === "processing";
  const backHref = job.parentId ? `/preview/${job.parentId}` : "/project";
  const hookNo = job.input.hookIndex != null ? `Hook #${job.input.hookIndex + 1}` : job.input.source === "autopilot" ? "Autopilot" : "Hook AI";
  const title = inFlight
    ? image
      ? "Sedang Membuat Foto Iklanmu…"
      : "Sedang Membuat Video Iklanmu…"
    : job.status === "completed"
      ? image
        ? "Foto Iklan Siap Download"
        : "Video Iklan UGC Siap Download"
      : "Render Gagal — Kredit Aman";
  const subtitle = [job.input.productName, hookNo, image ? "JPG 1080×1920" : `${job.input.resolution ?? ""} MP4 Tanpa Watermark`.trim()].join(" • ");

  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pt-gutter-lg pb-section flex flex-col gap-gutter-lg">
      {/* Contextual header & status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md pb-gutter-md border-b border-light-outline">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-gutter-md min-w-0">
          <Link
            href={backHref}
            className="self-start inline-flex items-center gap-gutter-xs px-3 py-1.5 rounded-full bg-light-surface-card border border-light-outline font-label text-label-md text-light-on-surface hover:bg-light-surface-container transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary"
          >
            <Icon name="arrow_back" className="text-body-lg" />
            {job.parentId ? "Kembali ke Preview" : "Proyek Saya"}
          </Link>
          <div className="flex flex-col min-w-0">
            <h1 className="font-headline text-headline-md text-light-on-surface">{title}</h1>
            <p className="font-body text-body-sm text-light-muted truncate">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-gutter-sm self-start sm:self-auto" aria-live="polite">
          <StatusPill status={job.status} pct={pct} retrying={job.retryCount > 0 && inFlight} />
        </div>
      </div>

      <PipelineStrip stages={stages} status={job.status} step={job.progressStep} />

      {inFlight ? <ProjectLoading job={job} stages={stages} pct={pct} mockMode={mockMode} /> : null}
      {job.status === "completed" ? (
        <ProjectResult job={job} mockMode={mockMode} onSimulateFailure={() => rerender("fail")} simulating={rerendering === "fail"} />
      ) : null}
      {job.status === "failed" ? (
        <ProjectFailed job={job} onRetry={() => rerender("retry")} retrying={rerendering === "retry"} needCredits={needCredits} />
      ) : null}
    </section>
  );
}

function InitialSkeleton() {
  return (
    <section
      className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pt-gutter-lg pb-section flex flex-col gap-gutter-lg"
      aria-busy="true"
      aria-label="Memuat proyek"
    >
      <div className="flex items-center gap-gutter-md pb-gutter-md border-b border-light-outline">
        <div className="skeleton h-8 w-40 rounded-full" />
        <div className="flex flex-col gap-2">
          <div className="skeleton h-5 w-64 rounded" />
          <div className="skeleton h-3.5 w-48 rounded" />
        </div>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-11 rounded-md" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl">
        <div className="lg:col-span-5 skeleton aspect-[9/16] max-h-[520px] rounded-lg" />
        <div className="lg:col-span-7 flex flex-col gap-gutter-md">
          <div className="skeleton h-40 rounded-lg" />
          <div className="skeleton h-32 rounded-lg" />
        </div>
      </div>
      <span className="sr-only">
        <Spinner /> Memuat…
      </span>
    </section>
  );
}

function AccessState({ error, id }: { error: LoadError; id: string }) {
  const next = `/project/${id}`;
  const cfg =
    error.status === 401
      ? {
          icon: "lock",
          title: "Masuk untuk melihat proyek ini",
          body: "Video hasil render tersimpan di akunmu. Masuk dengan kode OTP WhatsApp/email yang sama saat membeli kredit.",
          cta: <ButtonLink href={`/masuk?next=${encodeURIComponent(next)}`} variant="dark" icon="login">Masuk Sekarang</ButtonLink>,
        }
      : error.status === 403
        ? {
            icon: "block",
            title: "Proyek ini milik akun lain",
            body: "Kamu sedang masuk dengan akun yang berbeda. Coba keluar lalu masuk dengan akun yang membuat video ini.",
            cta: <ButtonLink href="/project" variant="dark" icon="video_library">Lihat Proyek Saya</ButtonLink>,
          }
        : {
            icon: "search_off",
            title: "Proyek tidak ditemukan",
            body: "Link proyek mungkin salah atau proyeknya sudah dihapus otomatis (hasil disimpan 7 hari).",
            cta: <ButtonLink href="/" variant="primary" icon="auto_awesome">Buat Iklan Baru</ButtonLink>,
          };
  return (
    <section className="max-w-[560px] w-full mx-auto px-gutter-md sm:px-gutter-xl py-section">
      <Card className="p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
        <span className="w-12 h-12 rounded-full bg-light-surface-container text-light-on-surface inline-flex items-center justify-center">
          <Icon name={cfg.icon} className="text-headline-md" />
        </span>
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-md text-light-on-surface">{cfg.title}</h1>
          <p className="font-body text-body-md text-light-muted text-pretty">{cfg.body}</p>
        </div>
        {cfg.cta}
      </Card>
    </section>
  );
}
