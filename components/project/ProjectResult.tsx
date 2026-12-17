"use client";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { formatDate } from "@/lib/format";
import { VideoPlayer } from "./VideoPlayer";
import { isImageJob, modeLabel } from "./meta";
import type { JobDetail } from "./types";

function slug(s: string) {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "iklan"
  );
}

/** Selesai: 9:16 player (or image), Download, Copy Caption, job details, CTAs, agency banner. */
export function ProjectResult({
  job,
  mockMode,
  onSimulateFailure,
  simulating,
}: {
  job: JobDetail;
  mockMode: boolean;
  onSimulateFailure: () => void;
  simulating: boolean;
}) {
  const image = isImageJob(job);
  const o = job.outputs;
  const caption = o.caption ?? job.script?.caption ?? "";
  const hashtags = o.hashtags ?? job.script?.hashtags ?? [];
  const copyText = [caption, hashtags.join(" ")].filter(Boolean).join("\n\n");
  const fileBase = `kilatads-${slug(job.input.productName)}-${job.id.slice(0, 6)}`;
  const againHref = job.parentId ? `/preview/${job.parentId}` : "/";
  const assetUrl = image ? o.imageUrl : o.videoUrl;

  const details: Array<{ k: string; v: string }> = [
    { k: "Mode", v: modeLabel(job.actionCode) },
    { k: "Resolusi file", v: "1080×1920 (9:16)" },
    ...(image ? [] : [{ k: "Durasi", v: o.durationSec ? `${o.durationSec.toFixed(1)} detik` : "—" }]),
    { k: "Kredit terpakai", v: `${job.creditsCharged} kredit` },
    { k: "Gaya bahasa", v: job.input.styleLabel },
    { k: "Selesai", v: job.completedAt ? formatDate(job.completedAt, true) : "—" },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg lg:gap-gutter-xl items-start">
      {/* Left: player / image */}
      <div className="lg:col-span-5 flex flex-col gap-gutter-md">
        <Card tone="muted" className="p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface">{image ? "Foto Iklan 9:16 (JPG)" : "Video Final 9:16 (MP4)"}</span>
            <span className="px-2.5 py-0.5 rounded-full bg-lime-soft text-light-on-primary-container font-label text-label-sm">
              {job.actionCode === "video_pro_10" || image ? "1080p HD" : "768p → 1080p"}
            </span>
          </div>
          {image ? (
            <div className="relative aspect-[9/16] w-full max-w-[300px] mx-auto rounded-md overflow-hidden border border-light-outline bg-light-surface-container">
              {o.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={o.imageUrl} alt={`Foto iklan ${job.input.productName}`} className="w-full h-full object-cover" />
              ) : null}
            </div>
          ) : o.videoUrl ? (
            <VideoPlayer src={o.videoUrl} poster={o.posterUrl} title={`Video iklan UGC ${job.input.productName}`} />
          ) : (
            <p className="font-body text-body-sm text-light-muted text-center py-gutter-xl">File video tidak ditemukan.</p>
          )}
        </Card>
      </div>

      {/* Right: actions */}
      <div className="lg:col-span-7 flex flex-col gap-gutter-md">
        <Card className="p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              {image ? "Foto Iklan Siap Upload ke Shopee & TikTok" : "Video MP4 Siap Upload ke TikTok & Shopee"}
            </h2>
            <p className="font-body text-body-sm text-light-muted tabular-nums">
              {image
                ? "Full HD 1080×1920 • JPG • Hook sudah tertempel"
                : `Durasi ${o.durationSec ? `${Math.round(o.durationSec)} detik` : "—"} • Full HD 1080×1920 • Voiceover & subtitle Bahasa Indonesia`}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm">
            {assetUrl ? (
              <a href={assetUrl} download={`${fileBase}.${image ? "jpg" : "mp4"}`} className={buttonClass("primary", "lg", "flex-1")}>
                <Icon name="download" className="text-[1.2em]" />
                {image ? "Download Foto JPG" : "Download MP4 (Tanpa Watermark)"}
              </a>
            ) : null}
            <ButtonLink href={againHref} variant="outline" size="lg" icon="auto_awesome">
              Buat Video Lagi
            </ButtonLink>
          </div>
          {!image && o.srtUrl ? (
            <a
              href={o.srtUrl}
              download={`${fileBase}.srt`}
              className="self-start inline-flex items-center gap-1 font-label text-label-md text-light-muted hover:text-light-on-surface underline underline-offset-2"
            >
              <Icon name="subtitles" className="text-body-lg" />
              Download subtitle (.srt)
            </a>
          ) : null}
        </Card>

        {copyText ? (
          <Card tone="muted" className="p-gutter-lg flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-gutter-sm">
              <h3 className="font-headline text-title-md text-light-on-surface">Caption &amp; Hashtag Siap Posting</h3>
              <CopyButton text={copyText} label="Copy Caption" copiedLabel="Tersalin!" />
            </div>
            <div className="bg-light-surface border border-light-outline rounded-md p-gutter-md font-body text-body-md text-light-on-surface text-pretty flex flex-col gap-gutter-sm">
              {caption ? <p className="whitespace-pre-line">{caption}</p> : null}
              {hashtags.length ? <p className="text-light-muted font-label text-label-md">{hashtags.join(" ")}</p> : null}
            </div>
          </Card>
        ) : null}

        <Card className="p-gutter-lg flex flex-col gap-gutter-sm">
          <h3 className="font-headline text-title-md text-light-on-surface">Detail Render</h3>
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-gutter-md gap-y-gutter-sm">
            {details.map((d) => (
              <div key={d.k} className="flex flex-col min-w-0">
                <dt className="font-label text-label-sm text-light-muted">{d.k}</dt>
                <dd className="font-label text-label-md text-light-on-surface tabular-nums truncate">{d.v}</dd>
              </div>
            ))}
          </dl>
        </Card>

        {/* Subtle B2B agency banner */}
        <div className="bg-light-surface border border-light-outline rounded-lg p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <span className="w-9 h-9 rounded-full bg-lime-soft text-light-on-primary-container inline-flex items-center justify-center shrink-0">
              <Icon name="movie_edit" className="text-title-md" />
            </span>
            <div className="flex flex-col">
              <span className="font-label text-label-lg text-light-on-surface">Butuh 10 video iklan dikerjakan langsung oleh tim kami?</span>
              <span className="font-body text-body-sm text-light-muted">Cocok untuk brand &amp; agensi yang butuh produksi rutin tiap minggu.</span>
            </div>
          </div>
          <ButtonLink href="/pricing" variant="dark" size="sm" iconRight="arrow_forward" className="shrink-0 self-start sm:self-auto">
            Pesan Paket Agensi
          </ButtonLink>
        </div>

        {mockMode && job.parentId && job.actionCode ? (
          <button
            type="button"
            onClick={onSimulateFailure}
            disabled={simulating}
            className="self-start inline-flex items-center gap-1 font-label text-label-sm text-light-muted hover:text-light-on-surface underline underline-offset-2 disabled:opacity-60"
          >
            {simulating ? <Spinner /> : <Icon name="science" className="text-[15px]" />}
            Simulasi render gagal (mode mock)
          </button>
        ) : null}
      </div>
    </div>
  );
}
