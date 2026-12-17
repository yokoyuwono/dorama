"use client";
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { PRICING } from "@/lib/pricing";
import { formatDate } from "@/lib/format";

function useCountdown(target: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!target) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [target]);
  const ms = target ? Math.max(0, new Date(target).getTime() - now) : 0;
  const h = Math.floor(ms / 3600_000);
  const m = Math.floor((ms % 3600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return { ms, label: [h, m, s].map((n) => String(n).padStart(2, "0")).join(":") };
}

/** Stitch "Quota Limit Modal" — shown on 429 preview_limit. */
export function QuotaLimitModal({
  open,
  resetAt,
  onClose,
  mockMode,
  onMockReset,
  resetting,
}: {
  open: boolean;
  resetAt: string | null;
  onClose: () => void;
  mockMode: boolean;
  onMockReset: () => void;
  resetting?: boolean;
}) {
  const { ms, label } = useCountdown(open ? resetAt : null);
  const { maxPerWindow, windowHours } = PRICING.freePreview;
  return (
    <Modal open={open} onClose={onClose} size="sm">
      <div className="flex flex-col gap-gutter-md -mt-gutter-sm">
        <span className="w-10 h-10 rounded-full bg-lime-soft text-light-on-primary-container inline-flex items-center justify-center">
          <Icon name="bolt" className="text-title-lg" />
        </span>
        <div className="flex flex-col gap-gutter-xs">
          <h3 className="font-headline text-title-lg text-light-on-surface">Kuota Preview Gratis Habis</h3>
          <p className="font-body text-body-md text-light-muted text-pretty">
            Jatah Free Preview ({maxPerWindow}x per {windowHours} jam) sudah terpakai dari jaringan ini. Lanjutkan dengan paket kredit eceran via QRIS — mulai dari paket termurah, tanpa langganan.
          </p>
        </div>
        {resetAt ? (
          <div className="flex items-center justify-between gap-gutter-sm rounded-md bg-light-surface-card border border-light-outline px-gutter-md py-3">
            <span className="inline-flex items-center gap-1.5 font-label text-label-md text-light-muted">
              <Icon name="schedule" className="text-body-lg" />
              {ms > 0 ? "Kuota reset dalam" : "Kuota sudah reset"}
            </span>
            <span className="font-headline text-title-lg text-light-on-surface tabular-nums" title={formatDate(resetAt, true)}>
              {ms > 0 ? label : "Coba lagi"}
            </span>
          </div>
        ) : null}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm pt-1">
          <ButtonLink href="/pricing" className="flex-1" iconRight="arrow_forward">
            Lihat Paket QRIS
          </ButtonLink>
          <Button variant="outline" onClick={onClose}>
            Tutup
          </Button>
        </div>
        {mockMode ? (
          <div className="flex items-center justify-between gap-gutter-sm rounded-md border border-dashed border-light-outline-strong px-gutter-md py-2.5">
            <span className="font-body text-body-sm text-light-muted">Mode mock: reset kuota untuk demo.</span>
            <Button variant="ghost" size="sm" icon="restart_alt" onClick={onMockReset} loading={resetting}>
              Reset limit (mode mock)
            </Button>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
