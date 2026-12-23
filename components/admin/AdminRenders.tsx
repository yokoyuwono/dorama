"use client";
import Link from "next/link";
import { useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { SegmentedToggle } from "@/components/ui/SegmentedToggle";
import { Select } from "@/components/ui/Field";
import { cn, formatDate } from "@/lib/format";
import {
  DataTable,
  JobStatus,
  LoadState,
  PageHead,
  Pager,
  td,
  useAdminData,
} from "./kit";

type Row = {
  id: string;
  jobType: string;
  actionLabel: string;
  status: string;
  progressStep: number;
  creditsCharged: number;
  errorMessage: string | null;
  retryCount: number;
  refundedAt: number | null;
  batchId: string | null;
  createdAt: number;
  startedAt: number | null;
  completedAt: number | null;
  productName: string | null;
  contact: string | null;
};
type Resp = {
  rows: Row[];
  total: number;
  page: number;
  limit: number;
  counts: Record<string, number>;
};
type Kind = "paid" | "preview" | "all";

/** /admin/render — queue & history; failed renders can be re-run (free for the buyer: already refunded). */
export function AdminRenders() {
  const toast = useToast();
  const [kind, setKind] = useState<Kind>("paid");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const qs = new URLSearchParams({ kind, page: String(page) });
  if (status) qs.set("status", status);
  const { data, error, loading, reload } = useAdminData<Resp>(
    `/api/admin/jobs?${qs}`,
  );
  const c = data?.counts ?? {};

  async function retry(id: string) {
    setBusy(id);
    try {
      await api(`/api/admin/jobs/${id}/retry`, { method: "POST" });
      toast({
        tone: "success",
        title: "Render diulang",
        description: "Masuk antrean lagi. Pembeli tidak dipotong kredit.",
      });
      await reload();
    } catch (e) {
      toast({
        tone: "error",
        title: "Gagal mengulang",
        description: e instanceof ApiError ? e.message : undefined,
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pt-gutter-lg pb-section flex flex-col gap-gutter-lg">
      <PageHead
        title="Render"
        sub={`${c.queued ?? 0} antre · ${c.processing ?? 0} diproses · ${c.failed ?? 0} gagal`}
      >
        <SegmentedToggle<Kind>
          options={[
            { value: "paid", label: "Berbayar" },
            { value: "preview", label: "Preview" },
            { value: "all", label: "Semua" },
          ]}
          value={kind}
          onChange={(v) => (setKind(v), setPage(1))}
          ariaLabel="Jenis render"
        />
        <div className="w-40">
          <Select
            value={status}
            onChange={(e) => (setStatus(e.target.value), setPage(1))}
            aria-label="Status"
          >
            <option value="">Semua status</option>
            <option value="queued">Antre</option>
            <option value="processing">Diproses</option>
            <option value="completed">Selesai</option>
            <option value="failed">Gagal</option>
          </Select>
        </div>
        <Button
          size="sm"
          variant="outline"
          icon="refresh"
          onClick={reload}
          loading={loading && !!data}
        >
          Muat ulang
        </Button>
      </PageHead>

      {!data ? (
        <LoadState loading={loading} error={error} onRetry={reload} />
      ) : null}
      {data ? (
        <div className="flex flex-col gap-gutter-md">
          <DataTable
            head={[
              "Produk",
              "Pembeli",
              "Mode",
              "Status",
              "Kredit",
              "Waktu",
              "",
            ]}
            minWidth={940}
          >
            {data.rows.length ? (
              data.rows.map((r) => {
                const secs =
                  r.startedAt && r.completedAt
                    ? Math.round((r.completedAt - r.startedAt) / 1000)
                    : null;
                return (
                  <tr key={r.id}>
                    <td className={td}>
                      {r.jobType === "free_preview" ? (
                        <span>{r.productName ?? "—"}</span>
                      ) : (
                        <Link
                          href={`/project/${r.id}`}
                          className="underline underline-offset-2 hover:text-light-muted"
                        >
                          {r.productName ?? "—"}
                        </Link>
                      )}
                      {r.batchId ? (
                        <div className="text-light-muted">Autopilot</div>
                      ) : null}
                    </td>
                    <td className={cn(td, "break-all")}>
                      {r.contact ?? "Tamu"}
                    </td>
                    <td className={td}>{r.actionLabel}</td>
                    <td className={td}>
                      <JobStatus status={r.status} />
                      {r.status === "failed" && r.errorMessage ? (
                        <div className="mt-1 max-w-[260px] text-light-error text-pretty">
                          {r.errorMessage}
                        </div>
                      ) : null}
                      {r.retryCount ? (
                        <div className="mt-1 text-light-muted">
                          dicoba ulang {r.retryCount}x
                        </div>
                      ) : null}
                    </td>
                    <td className={cn(td, "tabular-nums whitespace-nowrap")}>
                      {r.creditsCharged}
                      {r.refundedAt ? (
                        <div className="text-light-muted">di-refund</div>
                      ) : null}
                    </td>
                    <td
                      className={cn(td, "whitespace-nowrap text-light-muted")}
                    >
                      {formatDate(r.createdAt, true)}
                      {secs !== null ? <div>{secs} detik</div> : null}
                    </td>
                    <td className={cn(td, "text-right")}>
                      {r.status === "failed" && r.jobType !== "free_preview" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          icon="replay"
                          loading={busy === r.id}
                          onClick={() => retry(r.id)}
                        >
                          Ulangi
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td
                  colSpan={7}
                  className={cn(
                    td,
                    "text-center text-light-muted py-gutter-xl",
                  )}
                >
                  Tidak ada render.
                </td>
              </tr>
            )}
          </DataTable>
          <Pager
            page={data.page}
            limit={data.limit}
            total={data.total}
            onPage={setPage}
          />
        </div>
      ) : null}
    </section>
  );
}
