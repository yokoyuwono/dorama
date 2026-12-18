"use client";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { useSession } from "@/components/providers/SessionProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { formatDate, formatRupiah } from "@/lib/format";

type Row = {
  id: string;
  amount: number;
  method: string;
  account: string;
  accountName: string;
  status: "requested" | "paid" | "rejected";
  createdAt: string;
  paidAt: string | null;
  code: string;
};

/** Admin: Friday payout queue for affiliate withdrawals. */
export function PayoutPanel() {
  const { user } = useSession();
  const toast = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<{ withdrawals: Row[] }>("/api/admin/withdrawals");
      setRows(r.withdrawals);
    } catch {
      setRows([]);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    if (user?.role === "admin") load();
  }, [user?.role, load]);

  if (user?.role !== "admin") return null;
  const pending = rows?.filter((r) => r.status === "requested") ?? [];

  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pb-section">
      <Card className="p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-title-lg text-light-on-surface">Pencairan Affiliate</h2>
            <p className="font-body text-body-sm text-light-muted">Transfer manual setiap Jumat, lalu tandai sebagai dibayar.</p>
          </div>
          <Badge tone={pending.length ? "warning" : "neutral"} icon="payments">
            {pending.length} menunggu
          </Badge>
        </header>
        {rows === null ? (
          <div className="h-16 rounded-md skeleton" />
        ) : rows.length === 0 ? (
          <p className="font-body text-body-md text-light-muted">Belum ada pengajuan tarik saldo.</p>
        ) : (
          <ul className="divide-y divide-light-outline">
            {rows.map((r) => (
              <li key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex flex-col">
                  <span className="font-label text-label-lg text-light-on-surface">
                    {formatRupiah(r.amount)} · <span className="text-light-muted">{r.code}</span>
                  </span>
                  <span className="font-body text-body-sm text-light-muted">
                    {r.method} {r.account} a.n. {r.accountName} · diajukan {formatDate(r.createdAt, true)}
                  </span>
                </div>
                {r.status === "requested" ? (
                  <Button
                    size="sm"
                    variant="dark"
                    icon="done_all"
                    loading={busy === r.id}
                    onClick={async () => {
                      setBusy(r.id);
                      try {
                        await api("/api/admin/withdrawals", { body: { id: r.id } });
                        toast({ tone: "success", title: "Ditandai sudah dibayar" });
                        await load();
                      } catch (e) {
                        toast({ tone: "error", title: e instanceof ApiError ? e.message : "Gagal memproses" });
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    Tandai Dibayar
                  </Button>
                ) : (
                  <Badge tone={r.status === "paid" ? "success" : "error"}>
                    <Icon name={r.status === "paid" ? "check" : "close"} className="text-[14px]" />
                    {r.status === "paid" ? `Dibayar ${r.paidAt ? formatDate(r.paidAt) : ""}` : "Ditolak"}
                  </Badge>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}
