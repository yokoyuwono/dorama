"use client";
/** Small building blocks shared by the owner dashboard pages. */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api, ApiError } from "@/lib/api-client";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/format";

/** GET an admin endpoint; refetches when the URL changes. */
export function useAdminData<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api<T>(url));
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  }, [url]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount / URL change
    load();
  }, [load]);
  return { data, error, loading, reload: load };
}

export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
      <div className="flex flex-col gap-0.5 min-w-0">
        <h1 className="font-headline text-headline-md text-light-on-surface">{title}</h1>
        {sub ? <p className="font-body text-body-sm text-light-muted">{sub}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-gutter-sm">{children}</div> : null}
    </header>
  );
}

export function StatTile({ label, value, sub, icon, tone = "plain" }: { label: string; value: ReactNode; sub?: ReactNode; icon: string; tone?: "plain" | "dark" }) {
  return (
    <div
      className={cn(
        "rounded-lg border p-gutter-md flex flex-col gap-1 min-w-0",
        tone === "dark" ? "bg-light-secondary border-light-secondary text-light-on-secondary" : "bg-light-surface border-light-outline",
      )}
    >
      <span className={cn("inline-flex items-center gap-1.5 font-label text-label-md", tone === "dark" ? "text-light-surface-container" : "text-light-muted")}>
        <Icon name={icon} className="text-body-lg" />
        {label}
      </span>
      <span className={cn("font-headline text-headline-md tabular-nums truncate", tone === "dark" ? "text-light-primary" : "text-light-on-surface")}>{value}</span>
      {sub ? <span className={cn("font-body text-body-sm", tone === "dark" ? "text-light-surface-container" : "text-light-muted")}>{sub}</span> : null}
    </div>
  );
}

const TRX: Record<string, { label: string; tone: BadgeTone }> = {
  settlement: { label: "Lunas", tone: "success" },
  pending: { label: "Menunggu", tone: "warning" },
  expire: { label: "Kedaluwarsa", tone: "neutral" },
  failed: { label: "Gagal", tone: "error" },
};
const JOB: Record<string, { label: string; tone: BadgeTone }> = {
  queued: { label: "Antre", tone: "info" },
  processing: { label: "Diproses", tone: "warning" },
  completed: { label: "Selesai", tone: "success" },
  failed: { label: "Gagal", tone: "error" },
};

export function TrxStatus({ status }: { status: string }) {
  const m = TRX[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={m.tone}>{m.label}</Badge>;
}

export function JobStatus({ status }: { status: string }) {
  const m = JOB[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={m.tone}>{m.label}</Badge>;
}

export function Pager({ page, limit, total, onPage }: { page: number; limit: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className="flex items-center justify-between gap-gutter-sm font-body text-body-sm text-light-muted">
      <span className="tabular-nums">
        {total ? `${(page - 1) * limit + 1}–${Math.min(page * limit, total)} dari ${total}` : "0 data"}
      </span>
      <div className="flex items-center gap-gutter-xs">
        <Button size="sm" variant="outline" icon="chevron_left" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Halaman sebelumnya" />
        <span className="tabular-nums px-1">
          {page}/{pages}
        </span>
        <Button size="sm" variant="outline" icon="chevron_right" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Halaman berikutnya" />
      </div>
    </div>
  );
}

export function LoadState({ loading, error, onRetry }: { loading: boolean; error: string | null; onRetry: () => void }) {
  if (error)
    return (
      <div role="alert" className="flex items-center justify-between gap-gutter-sm rounded-md border border-red-200 bg-red-50 px-gutter-md py-2.5 font-body text-body-sm text-light-error">
        {error}
        <Button size="sm" variant="outline" icon="refresh" onClick={onRetry}>
          Coba lagi
        </Button>
      </div>
    );
  if (loading)
    return (
      <div className="flex justify-center py-gutter-xl text-light-muted" aria-busy="true">
        <Spinner className="text-[24px]" />
      </div>
    );
  return null;
}

/** Table wrapper: horizontal scroll on small screens, consistent header/cell styles. */
export function DataTable({ head, children, minWidth = 760 }: { head: string[]; children: ReactNode; minWidth?: number }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-light-outline bg-light-surface">
      <table className="w-full text-left font-body text-body-sm" style={{ minWidth }}>
        <thead className="bg-light-surface-card text-light-muted font-label text-label-sm">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="px-gutter-md py-2.5 font-medium whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-light-outline text-light-on-surface">{children}</tbody>
      </table>
    </div>
  );
}

export const td = "px-gutter-md py-2.5 align-top";
