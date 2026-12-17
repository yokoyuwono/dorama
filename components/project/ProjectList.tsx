"use client";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { api, ApiError } from "@/lib/api-client";
import { useSession } from "@/components/providers/SessionProvider";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { formatDate } from "@/lib/format";
import { formatDuration, STATUS_META } from "./meta";
import type { JobListItem } from "./types";

type State = { kind: "loading" } | { kind: "anon" } | { kind: "error"; message: string } | { kind: "ok"; jobs: JobListItem[] };

/** /project — Proyek Saya: grid of the user's render jobs. Polls while something is still rendering. */
export function ProjectList() {
  const { user, loading } = useSession();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const r = await api<{ jobs: JobListItem[] }>("/api/jobs");
        if (cancelled) return;
        setState({ kind: "ok", jobs: r.jobs });
        if (r.jobs.some((j) => j.status === "queued" || j.status === "processing")) timer = setTimeout(load, 4000);
      } catch (e) {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) setState({ kind: "anon" });
        else setState({ kind: "error", message: e instanceof Error ? e.message : "Gagal memuat proyek." });
      }
    };
    load();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [loading, user?.id]);

  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pt-gutter-lg pb-section flex flex-col gap-gutter-lg">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md pb-gutter-md border-b border-light-outline">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg-mobile sm:text-headline-lg text-light-on-surface">Proyek Saya</h1>
          <p className="font-body text-body-md text-light-muted">Semua video & foto iklan yang pernah kamu render. File disimpan 7 hari — download sebelum kedaluwarsa.</p>
        </div>
        {state.kind === "ok" && state.jobs.length ? (
          <ButtonLink href="/" variant="dark" icon="add">
            Buat Iklan Baru
          </ButtonLink>
        ) : null}
      </div>

      {state.kind === "loading" ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-gutter-md" aria-busy="true" aria-label="Memuat proyek">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <div className="skeleton aspect-[9/16] rounded-lg" />
              <div className="skeleton h-4 w-3/4 rounded" />
              <div className="skeleton h-3 w-1/2 rounded" />
            </div>
          ))}
        </div>
      ) : null}

      {state.kind === "anon" ? (
        <EmptyCard
          icon="lock"
          title="Masuk untuk melihat proyekmu"
          body="Video hasil render tersimpan di akun yang kamu pakai saat membeli kredit."
          cta={
            <ButtonLink href={`/masuk?next=${encodeURIComponent("/project")}`} variant="dark" icon="login">
              Masuk Sekarang
            </ButtonLink>
          }
        />
      ) : null}

      {state.kind === "error" ? (
        <EmptyCard icon="cloud_off" title="Gagal memuat proyek" body={state.message} cta={null} />
      ) : null}

      {state.kind === "ok" && !state.jobs.length ? (
        <EmptyCard
          icon="video_library"
          title="Belum ada proyek"
          body="Upload 1 foto produk, pilih hook favorit dari preview gratis, lalu render jadi video iklan UGC 9:16."
          cta={
            <ButtonLink href="/" variant="primary" icon="auto_awesome">
              Buat Preview Gratis
            </ButtonLink>
          }
        />
      ) : null}

      {state.kind === "ok" && state.jobs.length ? (
        <ul className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-gutter-md">
          {state.jobs.map((j) => (
            <li key={j.id}>
              <ProjectCard job={j} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function ProjectCard({ job }: { job: JobListItem }) {
  const meta = STATUS_META[job.status];
  const inFlight = job.status === "queued" || job.status === "processing";
  return (
    <Link
      href={`/project/${job.id}`}
      className="group flex flex-col gap-gutter-sm rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary focus-visible:ring-offset-2"
    >
      <div className="relative aspect-[9/16] rounded-lg overflow-hidden border border-light-outline bg-light-surface-container">
        {job.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={job.thumbnailUrl}
            alt=""
            loading="lazy"
            className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${inFlight || job.status === "failed" ? "opacity-60 grayscale-[30%]" : ""}`}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-light-muted">
            <Icon name="image" className="text-headline-lg" />
          </div>
        )}
        <div className="absolute top-2 left-2">
          <Badge tone={meta.tone} icon={meta.icon} className="shadow-sm">
            {meta.label}
          </Badge>
        </div>
        {job.hasVideo ? (
          <span className="absolute inset-0 m-auto w-11 h-11 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center shadow-lg opacity-90 group-hover:opacity-100">
            <Icon name="play_arrow" fill className="text-headline-md" />
          </span>
        ) : null}
        {job.durationSec ? (
          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-light-secondary/85 text-light-on-secondary font-label text-label-sm tabular-nums">
            {formatDuration(job.durationSec)}
          </span>
        ) : null}
        {job.status === "failed" && job.refunded && job.creditsCharged > 0 ? (
          <span className="absolute bottom-2 left-2 right-2 px-2 py-1 rounded bg-light-surface/95 text-emerald-deep font-label text-label-sm text-center">
            {job.creditsCharged} kredit dikembalikan
          </span>
        ) : null}
      </div>
      <div className="flex flex-col px-0.5 min-w-0">
        <span className="font-label text-label-lg text-light-on-surface truncate group-hover:underline underline-offset-2">{job.productName}</span>
        <span className="font-body text-body-sm text-light-muted truncate">
          {job.actionLabel} • {formatDate(job.createdAt)}
        </span>
      </div>
    </Link>
  );
}

function EmptyCard({ icon, title, body, cta }: { icon: string; title: string; body: string; cta: ReactNode }) {
  return (
    <Card tone="muted" className="p-gutter-xl flex flex-col items-center text-center gap-gutter-md max-w-[560px] w-full mx-auto">
      <span className="w-12 h-12 rounded-full bg-light-surface border border-light-outline text-light-on-surface inline-flex items-center justify-center">
        <Icon name={icon} className="text-headline-md" />
      </span>
      <div className="flex flex-col gap-gutter-xs">
        <h2 className="font-headline text-title-lg text-light-on-surface">{title}</h2>
        <p className="font-body text-body-md text-light-muted text-pretty">{body}</p>
      </div>
      {cta}
    </Card>
  );
}
