"use client";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { OtpInput } from "@/components/ui/OtpInput";
import type { OtpFlow } from "./useOtpFlow";

/** Step 2 of the OTP flow: 4 boxes, mock dev hint, resend countdown, back link. */
export function OtpStep({
  flow,
  onSubmit,
  submitLabel = "Verifikasi",
  backLabel = "Ganti email / nomor",
}: {
  flow: OtpFlow;
  onSubmit: (code: string) => void;
  submitLabel?: string;
  backLabel?: string;
}) {
  const { sent, code, setCode, verifying, requesting, error, cooldown, request, back } = flow;
  if (!sent) return null;
  const submit = (v: string) => {
    if (!verifying) onSubmit(v);
  };
  const via = sent.channel === "whatsapp" ? "WhatsApp" : "email";

  return (
    <form
      className="flex flex-col gap-gutter-md"
      onSubmit={(e) => {
        e.preventDefault();
        submit(code);
      }}
    >
      <div className="flex items-start gap-gutter-sm rounded-md bg-light-surface-card border border-light-outline p-gutter-sm">
        <span className="w-8 h-8 shrink-0 rounded-full bg-lime-soft text-light-on-primary-container inline-flex items-center justify-center">
          <Icon name={sent.channel === "whatsapp" ? "chat" : "mail"} className="text-[18px]" />
        </span>
        <p className="font-body text-body-sm text-light-muted">
          Kode 4 digit sudah dikirim via {via} ke <strong className="text-light-on-surface break-all">{sent.contact}</strong>. Berlaku{" "}
          {Math.round(sent.expiresInSec / 60)} menit.
        </p>
      </div>

      {sent.devCode ? (
        <div className="flex items-center justify-between gap-gutter-sm rounded-md border border-dashed border-lime-hover bg-lime-soft/60 px-gutter-sm py-2">
          <span className="inline-flex items-center gap-1.5 font-label text-label-md text-light-on-primary-container">
            <Icon name="science" className="text-[18px]" />
            Kode OTP (mode mock): <span className="font-headline tracking-[0.2em] tabular-nums">{sent.devCode}</span>
          </span>
          <Button
            size="sm"
            variant="dark"
            disabled={verifying}
            onClick={() => {
              setCode(sent.devCode!);
              submit(sent.devCode!);
            }}
          >
            Isi otomatis
          </Button>
        </div>
      ) : null}

      <div className="flex flex-col items-center gap-gutter-sm">
        <OtpInput value={code} onChange={setCode} autoFocus invalid={!!error} disabled={verifying} onComplete={submit} />
        {error ? (
          <p role="alert" className="inline-flex items-center gap-1 font-body text-body-sm text-light-error text-center">
            <Icon name="error" className="text-[15px]" />
            {error}
          </p>
        ) : null}
      </div>

      <Button type="submit" size="lg" loading={verifying} disabled={code.length !== 4} iconRight="arrow_forward" className="w-full">
        {submitLabel}
      </Button>

      <div className="flex items-center justify-between gap-gutter-sm">
        <button
          type="button"
          onClick={back}
          className="inline-flex items-center gap-1 font-label text-label-md text-light-muted hover:text-light-on-surface transition-colors duration-state-change"
        >
          <Icon name="arrow_back" className="text-[16px]" />
          {backLabel}
        </button>
        <button
          type="button"
          disabled={cooldown > 0 || requesting}
          onClick={() => request(sent.contact)}
          className="font-label text-label-md text-light-on-surface underline underline-offset-2 disabled:no-underline disabled:text-light-muted disabled:cursor-not-allowed"
          aria-live="polite"
        >
          {requesting ? "Mengirim…" : cooldown > 0 ? `Kirim ulang (${cooldown} dtk)` : "Kirim ulang kode"}
        </button>
      </div>
    </form>
  );
}
