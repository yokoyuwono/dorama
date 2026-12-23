"use client";
import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { api, ApiError } from "@/lib/api-client";
import { formatDate, formatRupiah } from "@/lib/format";
import { PRICING } from "@/lib/pricing";
import { ACCOUNT_RE, PAYOUT_METHODS, maskAccount, nextFriday, payoutKind, sanitizeAccountNumber, type AffiliateInfo, type WithdrawalRow } from "./types";

/** "Tarik Saldo" — withdraw the whole available balance (min Rp 50.000), paid out every Friday. */
export function WithdrawModal({
  open,
  onClose,
  affiliate,
  available,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  affiliate: AffiliateInfo;
  available: number;
  onDone: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Tarik Saldo Komisi" description="Seluruh saldo Siap Cair akan diajukan untuk dicairkan." size="sm">
      <WithdrawForm affiliate={affiliate} available={available} onClose={onClose} onDone={onDone} />
    </Modal>
  );
}

function WithdrawForm({ affiliate, available, onClose, onDone }: { affiliate: AffiliateInfo; available: number; onClose: () => void; onDone: () => void }) {
  const [method, setMethod] = useState(affiliate.payoutBank ?? "");
  const [account, setAccount] = useState(affiliate.payoutAccount ?? "");
  const [accountName, setAccountName] = useState(affiliate.payoutName ?? "");
  const [errors, setErrors] = useState<Partial<Record<"method" | "account" | "accountName" | "form", string>>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<WithdrawalRow | null>(null);
  const min = PRICING.affiliate.minWithdrawIdr;
  const payDate = nextFriday();
  const ewallet = payoutKind(method) === "ewallet";

  if (done) {
    return (
      <div className="flex flex-col items-center text-center gap-gutter-md py-gutter-sm">
        <span className="w-14 h-14 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center">
          <Icon name="check" className="text-[30px]" />
        </span>
        <div className="flex flex-col gap-1">
          <h3 className="font-headline text-title-lg text-light-on-surface">Pengajuan terkirim!</h3>
          <p className="font-body text-body-md text-light-muted">
            <strong className="text-light-on-surface">{formatRupiah(done.amount)}</strong> ke {done.method} {maskAccount(done.account)} a.n. {done.accountName}.
          </p>
          <p className="font-body text-body-sm text-light-muted">
            Dicairkan admin hari {PRICING.affiliate.payoutDay}, {formatDate(payDate)}. Status bisa dipantau di Riwayat Penarikan.
          </p>
        </div>
        <Button variant="dark" className="w-full" onClick={onClose}>
          Selesai
        </Button>
      </div>
    );
  }

  const below = available < min;

  return (
    <form
      noValidate
      className="flex flex-col gap-gutter-md"
      onSubmit={async (e) => {
        e.preventDefault();
        const v: typeof errors = {};
        if (!method) v.method = "Pilih bank / e-wallet.";
        if (!ACCOUNT_RE.test(account)) v.account = "Nomor harus 6–20 digit angka.";
        if (accountName.trim().length < 3) v.accountName = "Nama pemilik minimal 3 karakter.";
        setErrors(v);
        if (Object.keys(v).length) return;
        setBusy(true);
        try {
          const r = await api<{ ok: boolean; withdrawal: WithdrawalRow }>("/api/affiliate/withdraw", {
            body: { method, account, accountName: accountName.trim() },
          });
          setDone(r.withdrawal);
          onDone();
        } catch (err) {
          const field = err instanceof ApiError ? String(err.data.field ?? "") : "";
          const msg = err instanceof ApiError ? err.message : "Gagal mengajukan penarikan. Coba lagi.";
          setErrors(field && ["method", "account", "accountName"].includes(field) ? { [field]: msg } : { form: msg });
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="rounded-lg border-2 border-lime-hover bg-lime-soft/40 p-gutter-md flex flex-col gap-0.5">
        <span className="font-label text-label-sm text-light-muted">Jumlah ditarik (semua saldo Siap Cair)</span>
        <span className="font-headline text-headline-md text-light-on-surface tabular-nums">{formatRupiah(available)}</span>
        <span className="font-body text-body-sm text-light-muted">Minimal {formatRupiah(min)} · tanpa biaya admin</span>
      </div>

      <Field label="Metode Pencairan" htmlFor="wd-method" required error={errors.method}>
        <Select id="wd-method" value={method} onChange={(e) => setMethod(e.target.value)} aria-invalid={!!errors.method || undefined}>
          <option value="">Pilih bank / e-wallet…</option>
          {PAYOUT_METHODS.map((m) => (
            <option key={m.code} value={m.code}>
              {m.label} {m.kind === "ewallet" ? "(e-wallet)" : ""}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={ewallet ? "No. HP E-Wallet" : "No. Rekening"} htmlFor="wd-acc" required error={errors.account}>
        <Input
          id="wd-acc"
          inputMode="numeric"
          value={account}
          onChange={(e) => setAccount(sanitizeAccountNumber(e.target.value))}
          aria-invalid={!!errors.account || undefined}
        />
      </Field>
      <Field label="Nama Pemilik" htmlFor="wd-name" required error={errors.accountName}>
        <Input id="wd-name" value={accountName} onChange={(e) => setAccountName(e.target.value)} maxLength={80} aria-invalid={!!errors.accountName || undefined} />
      </Field>

      <p className="flex items-start gap-1.5 rounded-md bg-light-surface-card border border-light-outline p-gutter-sm font-body text-body-sm text-light-muted">
        <Icon name="event" className="text-[18px] mt-0.5" />
        Dicairkan admin setiap hari {PRICING.affiliate.payoutDay}. Pengajuan ini dijadwalkan cair {formatDate(payDate)}. Data rekening disimpan untuk penarikan berikutnya.
      </p>

      {errors.form ? (
        <p role="alert" className="inline-flex items-center gap-1 font-body text-body-sm text-light-error">
          <Icon name="error" className="text-[15px]" />
          {errors.form}
        </p>
      ) : null}

      <div className="flex flex-col-reverse sm:flex-row gap-gutter-sm">
        <Button variant="outline" onClick={onClose} className="sm:flex-none">
          Batal
        </Button>
        <Button type="submit" loading={busy} disabled={below} icon="account_balance_wallet" className="flex-1">
          Ajukan {formatRupiah(available)}
        </Button>
      </div>
    </form>
  );
}
