"use client";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { formatDate } from "@/lib/format";
import { modeLabel, SUPPORT_WA_URL } from "./meta";
import type { JobDetail } from "./types";

/** Gagal: friendly error card, auto-refund badge, retry + support CTAs. */
export function ProjectFailed({
  job,
  onRetry,
  retrying,
  needCredits,
}: {
  job: JobDetail;
  onRetry: () => void;
  retrying: boolean;
  needCredits: { required: number; balance: number } | null;
}) {
  const canRetry = Boolean(job.parentId && job.actionCode);
  const refundText = job.refunded
    ? job.creditsCharged > 0
      ? `${job.creditsCharged} kredit sudah dikembalikan otomatis`
      : "Tidak ada kredit yang terpotong"
    : job.creditsCharged > 0
      ? "Pengembalian kredit sedang diproses"
      : "Tidak ada kredit yang terpotong";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg lg:gap-gutter-xl items-start">
      <div className="lg:col-span-7 flex flex-col gap-gutter-md">
        <Card className="p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-md border-red-200" role="alert">
          <div className="flex items-start gap-gutter-md">
            <span className="w-11 h-11 rounded-full bg-red-50 text-light-error border border-red-200 inline-flex items-center justify-center shrink-0">
              <Icon name="error" className="text-headline-md" />
            </span>
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-headline text-title-lg text-light-on-surface">Maaf, video gagal dirender</h2>
              <p className="font-body text-body-md text-light-muted text-pretty">
                Server AI sedang sibuk dan render tetap gagal setelah {job.retryCount > 0 ? "1x percobaan ulang otomatis" : "diproses"}. Ini bukan salahmu —
                foto & skrip kamu aman dan bisa langsung dirender ulang.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <Badge tone={job.refunded || job.creditsCharged === 0 ? "success" : "warning"} icon={job.refunded ? "currency_exchange" : "hourglass_top"}>
              {refundText}
            </Badge>
            {job.retryCount > 0 ? <Badge icon="refresh">Sudah dicoba ulang {job.retryCount}x</Badge> : null}
          </div>

          {needCredits ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm rounded-md bg-amber-50 border border-amber-200 px-gutter-md py-2.5">
              <p className="font-body text-body-sm text-amber-800">
                Kredit tidak cukup: butuh {needCredits.required}, saldo {needCredits.balance}.
              </p>
              <ButtonLink href="/pricing" variant="dark" size="sm" icon="add_card">
                Top Up Kredit
              </ButtonLink>
            </div>
          ) : null}

          <div className="flex flex-col sm:flex-row gap-gutter-sm pt-gutter-xs">
            {canRetry ? (
              <Button variant="primary" size="lg" icon="refresh" loading={retrying} onClick={onRetry} className="flex-1">
                Coba Render Lagi
              </Button>
            ) : (
              <ButtonLink href="/" variant="primary" size="lg" icon="auto_awesome" className="flex-1">
                Buat Iklan Baru
              </ButtonLink>
            )}
            <a href={SUPPORT_WA_URL + encodeURIComponent(job.id)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-gutter-xs rounded-full font-label text-label-lg px-gutter-xl py-3 bg-light-surface text-light-on-surface border border-light-outline hover:border-light-outline-strong hover:bg-light-surface-card transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary">
              <Icon name="support_agent" className="text-[1.2em]" />
              Hubungi Support
            </a>
          </div>
          {canRetry ? (
            <p className="font-body text-body-sm text-light-muted">
              Render ulang memotong {job.creditsCharged || "ulang"} kredit lagi — dan otomatis dikembalikan lagi kalau gagal.
            </p>
          ) : null}
        </Card>
      </div>

      <div className="lg:col-span-5 flex flex-col gap-gutter-md">
        <Card tone="muted" className="p-gutter-lg flex flex-col gap-gutter-sm">
          <h3 className="font-headline text-title-md text-light-on-surface">Detail Proyek</h3>
          <dl className="flex flex-col gap-gutter-sm">
            {[
              { k: "Produk", v: job.input.productName },
              { k: "Mode", v: modeLabel(job.actionCode) },
              { k: "Hook", v: job.input.hook || "—" },
              { k: "Dibuat", v: formatDate(job.createdAt, true) },
              { k: "ID Proyek", v: job.id.slice(0, 8).toUpperCase() },
            ].map((d) => (
              <div key={d.k} className="flex items-start justify-between gap-gutter-md">
                <dt className="font-label text-label-sm text-light-muted shrink-0">{d.k}</dt>
                <dd className="font-label text-label-md text-light-on-surface text-right text-pretty">{d.v}</dd>
              </div>
            ))}
          </dl>
          {job.errorMessage ? (
            <details className="mt-gutter-xs">
              <summary className="cursor-pointer font-label text-label-sm text-light-muted hover:text-light-on-surface">Detail teknis</summary>
              <p className="mt-1 font-mono text-[12px] leading-5 text-light-on-surface-container break-words">{job.errorMessage}</p>
            </details>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
