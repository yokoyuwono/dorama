"use client";
import { useEffect, useMemo, useState } from "react";
import { useSession } from "@/components/providers/SessionProvider";
import { PreviewView, type PreviewData } from "@/components/preview/PreviewView";
import { PipelineStrip } from "@/components/project/PipelineStrip";
import { ProjectLoading } from "@/components/project/ProjectLoading";
import { ProjectResult } from "@/components/project/ProjectResult";
import { StatusPill } from "@/components/project/StatusPill";
import { VIDEO_STAGES, progressPct } from "@/components/project/meta";
import type { JobDetail } from "@/components/project/types";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { FIRST_ORDER, getAction } from "@/lib/pricing";
import { PROMPTS } from "@/lib/prompts";
import { formatRupiah } from "@/lib/format";
import type { Demo } from "./data";

type Step = "preview" | "render" | "result";

const STAGE_MS = 2000;
const STAGE_NOTES = ["Menulis skrip voiceover…", "Menyusun foto komposisi…", "Merender video 9:16…", "Menambahkan suara, subtitle & musik…"];
const ACTION = getAction("video_hemat_5")!;

/**
 * /contoh/[slug] — the full journey with pre-rendered files: preview → render progress → result.
 * Nothing is uploaded, charged or rendered; the timings are shortened on purpose.
 */
export function DemoFlow({ demo }: { demo: Demo }) {
  const { firstOrderEligible } = useSession();
  const [step, setStep] = useState<Step>("preview");
  const [stage, setStage] = useState(0);
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [finishedAt, setFinishedAt] = useState<string | null>(null);
  const styleLabel = PROMPTS.styles.find((s) => s.code === demo.brief.style)?.label ?? demo.brief.style;

  // Advance one pipeline stage every STAGE_MS, then show the result.
  useEffect(() => {
    if (step !== "render") return;
    let n = 0;
    const t = setInterval(() => {
      n += 1;
      if (n < VIDEO_STAGES.length) return setStage(n);
      clearInterval(t);
      setFinishedAt(new Date().toISOString());
      setStep("result");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }, STAGE_MS);
    return () => clearInterval(t);
  }, [step]);

  const preview: PreviewData = useMemo(
    () => ({
      id: `contoh-${demo.slug}`,
      status: "ready",
      input: { ...demo.brief, styleLabel },
      hooks: demo.hooks.map((text) => ({ text, angle: "" })),
      imageUrl: demo.conceptUrl,
      productImageUrl: demo.photo.url,
      createdAt: new Date().toISOString(),
    }),
    [demo, styleLabel],
  );

  function startRender() {
    setStage(0);
    setStartedAt(new Date().toISOString());
    setStep("render");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const offer = firstOrderEligible ? (
    <>
      Video pertama <s>{formatRupiah(FIRST_ORDER.compareAtIdr)}</s> <b className="font-label text-light-on-surface">{formatRupiah(FIRST_ORDER.priceIdr)}</b>
    </>
  ) : (
    <>Mulai {formatRupiah(FIRST_ORDER.compareAtIdr)}</>
  );

  if (step === "preview") {
    return (
      <PreviewView
        id={preview.id}
        initialMode="video"
        demo={{
          data: preview,
          renderCard: (
            <div className="mt-gutter-xs bg-light-surface border-2 border-light-secondary rounded-lg p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h3 className="font-headline text-title-md text-light-on-surface">Lanjut Render Video</h3>
                <Badge tone="lime">Demo</Badge>
              </div>
              <div className="rounded-md bg-light-surface border-2 border-lime-hover p-gutter-md flex items-center justify-between gap-gutter-sm">
                <span className="inline-flex items-center gap-1.5 font-headline text-title-md text-light-on-surface">
                  <Icon name="movie" className="text-body-lg" />
                  {ACTION.label}
                </span>
                <span className="font-body text-body-sm text-light-muted">Suara, subtitle &amp; musik</span>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-gutter-md pt-gutter-sm border-t border-light-outline">
                <p className="font-body text-body-sm text-light-muted tabular-nums">{offer}</p>
                <Button size="lg" iconRight="arrow_forward" onClick={startRender} className="shrink-0">
                  Lihat Proses Render
                </Button>
              </div>
              <p className="-mt-gutter-sm font-body text-body-sm text-light-muted">Demo: tanpa bayar, hasilnya memakai Hook 1.</p>
            </div>
          ),
        }}
      />
    );
  }

  const done = step === "result";
  const job = demoJob(demo, styleLabel, done ? "completed" : "processing", Math.min(stage, VIDEO_STAGES.length - 1), startedAt, finishedAt);
  const pct = progressPct(job.status, job.progressStep, VIDEO_STAGES.length);

  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pt-gutter-lg pb-section flex flex-col gap-gutter-lg">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md pb-gutter-md border-b border-light-outline">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-gutter-md min-w-0">
          <button
            type="button"
            onClick={() => setStep("preview")}
            className="self-start inline-flex items-center gap-gutter-xs px-3 py-1.5 rounded-full bg-light-surface-card border border-light-outline font-label text-label-md text-light-on-surface hover:bg-light-surface-container transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary"
          >
            <Icon name="arrow_back" className="text-body-lg" />
            Kembali ke Preview
          </button>
          <div className="flex flex-col min-w-0">
            <h1 className="font-headline text-headline-md text-light-on-surface flex items-center gap-gutter-sm">
              {done ? "Video Iklan Siap Download" : "Sedang Membuat Video Iklan…"}
              <Badge tone="lime">Demo</Badge>
            </h1>
            <p className="font-body text-body-sm text-light-muted truncate">{demo.brief.productName} · Hook #1</p>
          </div>
        </div>
        <div className="flex items-center gap-gutter-sm self-start sm:self-auto" aria-live="polite">
          <StatusPill status={job.status} pct={pct} retrying={false} />
        </div>
      </div>

      {done ? (
        <>
          <div className="rounded-lg bg-light-secondary text-light-on-secondary p-gutter-md sm:p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-0.5">
              <span className="font-headline text-title-lg">Mau video seperti ini untuk produkmu?</span>
              <span className="font-body text-body-md text-light-surface-container">
                Preview gratis tanpa login{firstOrderEligible ? `, video pertama cuma ${formatRupiah(FIRST_ORDER.priceIdr)}` : ""}.
              </span>
            </div>
            <ButtonLink href="/#prompt-studio" size="lg" iconRight="arrow_forward" className="shrink-0">
              Coba dengan Produkku
            </ButtonLink>
          </div>
          <ProjectResult job={job} mockMode={false} onSimulateFailure={() => undefined} simulating={false} />
        </>
      ) : (
        <>
          <PipelineStrip stages={VIDEO_STAGES} status={job.status} step={job.progressStep} />
          <ProjectLoading
            job={job}
            stages={VIDEO_STAGES}
            pct={pct}
            mockMode={false}
            totalSec={(VIDEO_STAGES.length * STAGE_MS) / 1000}
            footnote="Demo dipercepat. Render asli sekitar 1–2 menit."
          />
        </>
      )}
    </section>
  );
}

function demoJob(demo: Demo, styleLabel: string, status: "processing" | "completed", step: number, startedAt: string | null, finishedAt: string | null): JobDetail {
  const now = new Date().toISOString();
  return {
    id: `contoh-${demo.slug}`,
    status,
    progressStep: step,
    progressLabel: STAGE_NOTES[step] ?? null,
    jobType: ACTION.jobType,
    actionCode: ACTION.code,
    actionLabel: ACTION.label,
    creditsCharged: ACTION.credits,
    refunded: false,
    errorMessage: null,
    parentId: null,
    input: {
      productName: demo.brief.productName,
      style: demo.brief.style,
      styleLabel,
      hook: demo.hooks[0],
      hookIndex: 0,
      resolution: ACTION.resolution ?? null,
      durationSec: ACTION.durationSec ?? null,
      productImageUrl: demo.photo.url,
      source: "demo",
    },
    script: { hook_text: demo.hooks[0], caption: demo.caption, hashtags: demo.hashtags },
    outputs: {
      videoUrl: demo.videoUrl,
      posterUrl: demo.posterUrl,
      srtUrl: demo.srtUrl,
      caption: demo.caption,
      hashtags: demo.hashtags,
      durationSec: demo.durationSec,
    },
    createdAt: startedAt ?? now,
    startedAt: startedAt ?? now,
    completedAt: status === "completed" ? (finishedAt ?? now) : null,
    retryCount: 0,
    queuePosition: null,
  };
}
