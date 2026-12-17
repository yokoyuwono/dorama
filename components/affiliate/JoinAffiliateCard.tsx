"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { api, ApiError } from "@/lib/api-client";
import { PRICING } from "@/lib/pricing";
import {
  ACCOUNT_RE,
  AFFILIATE_CODE_RE,
  PAYOUT_METHODS,
  payoutKind,
  sanitizeAccountNumber,
  sanitizeAffiliateCode,
  type AffiliateDashboardResponse,
} from "./types";
import { AffiliateRulesGrid, COMMISSION_RANGE } from "./AffiliateRules";

type Errors = Partial<Record<"code" | "payoutBank" | "payoutAccount" | "payoutName" | "form", string>>;

/** Logged-in user who is not an affiliate yet: choose code + payout account → POST /api/affiliate/join. */
export function JoinAffiliateCard({
  suggestedCode,
  defaultPayoutName,
  onJoined,
}: {
  suggestedCode: string;
  defaultPayoutName: string;
  onJoined: (d: AffiliateDashboardResponse) => void;
}) {
  const [code, setCode] = useState(suggestedCode);
  const [payoutBank, setPayoutBank] = useState("");
  const [payoutAccount, setPayoutAccount] = useState("");
  const [payoutName, setPayoutName] = useState(defaultPayoutName);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const ewallet = payoutKind(payoutBank) === "ewallet";

  const validate = (): Errors => {
    const e: Errors = {};
    if (!AFFILIATE_CODE_RE.test(code)) e.code = "3–16 karakter huruf besar / angka (A–Z, 0–9).";
    if (!payoutBank) e.payoutBank = "Pilih bank atau e-wallet.";
    if (!ACCOUNT_RE.test(payoutAccount)) e.payoutAccount = ewallet ? "Nomor e-wallet 6–20 digit." : "Nomor rekening 6–20 digit.";
    if (payoutName.trim().length < 3) e.payoutName = "Nama pemilik minimal 3 karakter.";
    return e;
  };

  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl">
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.1fr] gap-gutter-xl items-start">
        <div className="flex flex-col gap-gutter-md">
          <span className="self-start px-3 py-1 rounded-full bg-lime-soft text-light-on-primary-container font-label text-label-sm">
            Komisi {COMMISSION_RANGE} • Pembeli Diskon {PRICING.affiliate.buyerDiscountPct}%
          </span>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">Aktifkan Akun Affiliate</h1>
          <p className="font-body text-body-md text-light-muted text-pretty">
            Pilih kode referral unik dan rekening pencairan. Setelah aktif, kamu langsung dapat link untuk dibagikan dan dashboard komisi real-time.
          </p>
          <AffiliateRulesGrid compact className="lg:grid-cols-1 sm:grid-cols-2" />
        </div>

        <form
          noValidate
          className="bg-light-surface border border-light-outline rounded-xl p-gutter-lg sm:p-gutter-xl shadow-sm flex flex-col gap-gutter-md lg:sticky lg:top-24"
          onSubmit={async (e) => {
            e.preventDefault();
            const v = validate();
            setErrors(v);
            if (Object.keys(v).length) return;
            setBusy(true);
            try {
              const d = await api<AffiliateDashboardResponse>("/api/affiliate/join", { body: { code, payoutBank, payoutAccount, payoutName: payoutName.trim() } });
              onJoined(d);
            } catch (err) {
              if (err instanceof ApiError) {
                const field = String(err.data.field ?? "");
                setErrors(field && ["code", "payoutBank", "payoutAccount", "payoutName"].includes(field) ? { [field]: err.message } : { form: err.message });
              } else setErrors({ form: "Gagal mendaftar. Coba lagi." });
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2 className="font-headline text-title-lg text-light-on-surface">Data Affiliate</h2>

          <Field label="Kode Referral" htmlFor="aff-code" required error={errors.code} hint="Huruf besar & angka, 3–16 karakter. Dicek otomatis agar unik.">
            <Input
              id="aff-code"
              value={code}
              onChange={(e) => setCode(sanitizeAffiliateCode(e.target.value))}
              maxLength={16}
              autoCapitalize="characters"
              spellCheck={false}
              className="font-label tracking-wider uppercase"
              aria-invalid={!!errors.code || undefined}
            />
          </Field>
          <div className="rounded-md bg-light-surface-card border border-light-outline px-3 py-2 font-body text-body-sm text-light-muted break-all">
            Link kamu: <span className="font-label text-light-on-surface">{origin}/?ref={code || "KODE"}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-gutter-md">
            <Field label="Bank / E-Wallet" htmlFor="aff-bank" required error={errors.payoutBank}>
              <Select id="aff-bank" value={payoutBank} onChange={(e) => setPayoutBank(e.target.value)} aria-invalid={!!errors.payoutBank || undefined}>
                <option value="">Pilih…</option>
                <optgroup label="Bank">
                  {PAYOUT_METHODS.filter((m) => m.kind === "bank").map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="E-Wallet">
                  {PAYOUT_METHODS.filter((m) => m.kind === "ewallet").map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.label}
                    </option>
                  ))}
                </optgroup>
              </Select>
            </Field>
            <Field label={ewallet ? "No. HP E-Wallet" : "No. Rekening"} htmlFor="aff-acc" required error={errors.payoutAccount}>
              <Input
                id="aff-acc"
                inputMode="numeric"
                value={payoutAccount}
                onChange={(e) => setPayoutAccount(sanitizeAccountNumber(e.target.value))}
                placeholder={ewallet ? "0812xxxxxxx" : "1234567890"}
                aria-invalid={!!errors.payoutAccount || undefined}
              />
            </Field>
          </div>
          <Field label="Nama Pemilik Rekening" htmlFor="aff-name" required error={errors.payoutName} hint="Harus sama persis dengan nama di bank / e-wallet.">
            <Input
              id="aff-name"
              value={payoutName}
              onChange={(e) => setPayoutName(e.target.value)}
              autoComplete="name"
              maxLength={80}
              aria-invalid={!!errors.payoutName || undefined}
            />
          </Field>

          {errors.form ? (
            <p role="alert" className="inline-flex items-center gap-1 font-body text-body-sm text-light-error">
              <Icon name="error" className="text-[15px]" />
              {errors.form}
            </p>
          ) : null}

          <Button type="submit" size="lg" loading={busy} iconRight="arrow_forward" className="w-full">
            Aktifkan Affiliate
          </Button>
          <p className="font-body text-body-sm text-light-muted text-center">Gratis. Tier awal General {Math.round(PRICING.affiliate.tiers.general.rate * 100)}%.</p>
        </form>
      </div>
    </section>
  );
}
