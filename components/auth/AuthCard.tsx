"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { SegmentedToggle } from "@/components/ui/SegmentedToggle";
import { Spinner } from "@/components/ui/Spinner";
import { useSession } from "@/components/providers/SessionProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { maskContact } from "@/lib/format";
import { DemoAccountsHint } from "./DemoAccountsHint";
import { GoogleIcon } from "./GoogleIcon";
import { OtpStep } from "./OtpStep";
import { useOtpFlow } from "./useOtpFlow";

type Mode = "masuk" | "daftar";

/** Only same-site relative paths are allowed as redirect targets. */
export function safeNext(next: string | null | undefined) {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (next.startsWith("/masuk")) return "/";
  return next;
}

const COPY: Record<Mode, { title: string; subtitle: string; cta: string }> = {
  masuk: {
    title: "Masuk ke KilatAds AI",
    subtitle: "Kelola kredit QRIS, riwayat render MP4, dan link affiliate Anda.",
    cta: "Kirim Kode OTP",
  },
  daftar: {
    title: "Daftar Akun KilatAds AI",
    subtitle: "Gratis selamanya untuk preview. Top-up QRIS kapan saja.",
    cta: "Buat Akun & Kirim Kode",
  },
};

export function AuthCard({ next, initialMode = "masuk" }: { next: string | null; initialMode?: Mode }) {
  const router = useRouter();
  const toast = useToast();
  const { user, loading, mockMode, setUser, refresh, logout } = useSession();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const flow = useOtpFlow();
  const target = safeNext(next);
  const copy = COPY[mode];

  const onVerify = async (code: string) => {
    const u = await flow.verify(code, mode === "daftar" ? name.trim() : undefined);
    if (!u) return;
    setUser(u);
    void refresh();
    toast({
      tone: "success",
      title: mode === "daftar" ? "Akun siap dipakai!" : `Selamat datang${u.name ? `, ${u.name.split(" ")[0]}` : ""}!`,
      description: `Saldo kamu ${u.credits} kredit.`,
    });
    router.replace(target);
  };

  if (loading) {
    return (
      <Shell>
        <div className="flex items-center justify-center py-section text-light-muted" aria-busy="true">
          <Spinner className="text-[28px]" />
        </div>
      </Shell>
    );
  }

  if (user && !flow.sent) {
    return (
      <Shell>
        <div className="flex flex-col items-center text-center gap-gutter-md">
          <span className="w-12 h-12 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center">
            <Icon name="verified_user" fill className="text-[26px]" />
          </span>
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-md text-light-on-surface">Kamu sudah masuk</h1>
            <p className="font-body text-body-sm text-light-muted">
              {user.name ? `${user.name} · ` : ""}
              {maskContact(user.email || user.whatsapp || "")} · <strong className="text-light-on-surface">{user.credits} kredit</strong>
            </p>
          </div>
          {target !== "/" ? (
            <ButtonLink href={target} size="lg" iconRight="arrow_forward" className="w-full">
              Lanjutkan
            </ButtonLink>
          ) : null}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm w-full">
            <ButtonLink href="/" variant={target === "/" ? "primary" : "outline"} icon="auto_awesome">
              Buat Iklan AI
            </ButtonLink>
            <ButtonLink href="/project" variant="outline" icon="movie">
              Proyek Saya
            </ButtonLink>
            <ButtonLink href="/affiliate" variant="outline" icon="handshake">
              Affiliate
            </ButtonLink>
            {user.role === "admin" ? (
              <ButtonLink href="/admin/autopilot" variant="outline" icon="smart_toy">
                Autopilot
              </ButtonLink>
            ) : (
              <ButtonLink href="/pricing" variant="outline" icon="add_card">
                Top Up Kredit
              </ButtonLink>
            )}
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="font-label text-label-md text-light-muted hover:text-light-error transition-colors duration-state-change"
          >
            Bukan kamu? Keluar & ganti akun
          </button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex flex-col gap-gutter-md text-center">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-md text-light-on-surface">{flow.sent ? "Masukkan Kode OTP" : copy.title}</h1>
          <p className="font-body text-body-sm text-light-muted text-balance">
            {flow.sent ? "Satu langkah lagi — tanpa kata sandi, cukup kode 4 digit." : copy.subtitle}
          </p>
        </div>
        {!flow.sent ? (
          <SegmentedToggle
            ariaLabel="Pilih Masuk atau Daftar"
            className="w-full [&>button]:flex-1 [&>button]:justify-center"
            value={mode}
            onChange={(m) => {
              setMode(m);
              flow.setError(null);
            }}
            options={[
              { value: "masuk", label: "Masuk" },
              { value: "daftar", label: "Daftar Gratis" },
            ]}
          />
        ) : null}
      </div>

      {flow.sent ? (
        <OtpStep flow={flow} onSubmit={onVerify} submitLabel={mode === "daftar" ? "Verifikasi & Buat Akun" : "Verifikasi & Masuk"} />
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              disabled
              aria-describedby="google-soon"
              className="w-full inline-flex items-center justify-center gap-gutter-sm bg-light-surface border border-light-outline-strong text-light-on-surface px-gutter-lg py-2.5 rounded-full font-label text-label-md opacity-60 cursor-not-allowed"
            >
              <GoogleIcon />
              Lanjutkan dengan Google
              <span id="google-soon" className="ml-1 px-2 py-0.5 rounded-full bg-light-surface-container font-label text-label-sm text-light-muted">
                Segera hadir
              </span>
            </button>
          </div>

          <div className="flex items-center gap-gutter-sm">
            <div className="flex-1 h-px bg-light-outline" />
            <span className="font-label text-label-sm text-light-muted">pakai email / WhatsApp</span>
            <div className="flex-1 h-px bg-light-outline" />
          </div>

          <form
            className="flex flex-col gap-gutter-md"
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              if (mode === "daftar" && name.trim().length < 2) {
                setNameError("Isi nama toko / brand (min. 2 karakter).");
                return;
              }
              setNameError(null);
              await flow.request();
            }}
          >
            {mode === "daftar" ? (
              <Field label="Nama Toko / Brand" htmlFor="reg-brand" error={nameError} required>
                <Input
                  id="reg-brand"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="contoh: GlowSkin Official"
                  autoComplete="organization"
                  maxLength={80}
                  aria-invalid={!!nameError || undefined}
                />
              </Field>
            ) : null}
            <Field label="Email atau No. WhatsApp" htmlFor="auth-identity" error={flow.error} required hint="Kami kirim kode OTP 4 digit — tanpa kata sandi.">
              <Input
                id="auth-identity"
                value={flow.contact}
                onChange={(e) => flow.setContact(e.target.value)}
                placeholder="nama@toko.id atau 0812-3456-7890"
                autoComplete="username"
                inputMode="email"
                aria-invalid={!!flow.error || undefined}
              />
            </Field>
            <Button type="submit" size="lg" loading={flow.requesting} iconRight="arrow_forward" className="w-full mt-1">
              {copy.cta}
            </Button>
          </form>

          {mockMode ? (
            <DemoAccountsHint
              onPick={(email) => {
                flow.setContact(email);
                setMode("masuk");
                void flow.request(email);
              }}
            />
          ) : null}
        </>
      )}

      <p className="font-body text-body-sm text-light-muted text-center text-pretty">
        Dengan melanjutkan, kamu menyetujui{" "}
        <Link href="/pricing" className="underline underline-offset-2 hover:text-light-on-surface">
          ketentuan layanan & harga
        </Link>{" "}
        KilatAds AI.
      </p>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex-1 bg-light-surface-card flex items-center justify-center px-gutter-md py-gutter-xl sm:py-section">
      <div className="w-full max-w-[440px] flex flex-col gap-gutter-md">
        <div className="bg-light-surface border border-light-outline rounded-xl p-gutter-lg sm:p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">{children}</div>
        <p className="font-body text-body-sm text-light-muted text-center px-gutter-md text-pretty">
          Sudah pernah bayar QRIS tanpa login? Kredit & riwayat render tercatat di email / WhatsApp yang kamu isi saat checkout — masuk dengan kontak yang sama.
        </p>
        <Link
          href="/"
          className="self-center inline-flex items-center gap-gutter-xs font-label text-label-md text-light-muted hover:text-light-on-surface transition-colors duration-state-change"
        >
          <Icon name="arrow_back" className="text-[18px]" />
          Kembali ke Beranda
        </Link>
      </div>
    </div>
  );
}
