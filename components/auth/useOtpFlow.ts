"use client";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import type { SessionUser } from "@/components/providers/SessionProvider";

export type OtpSent = { contact: string; channel: "email" | "whatsapp"; expiresInSec: number; devCode?: string };

export const RESEND_COOLDOWN_SEC = 30;

/**
 * Contact → 4-digit OTP flow shared by /masuk and the "Cek Kredit" modal.
 * POST /api/auth/otp/request, POST /api/auth/otp/verify (signs the user in).
 */
export function useOtpFlow() {
  const [contact, setContact] = useState("");
  const [sent, setSent] = useState<OtpSent | null>(null);
  const [code, setCode] = useState("");
  const [requesting, setRequesting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const request = useCallback(
    async (override?: string) => {
      const value = (override ?? contact).trim();
      if (!value) {
        setError("Isi email atau nomor WhatsApp dulu.");
        return false;
      }
      setRequesting(true);
      setError(null);
      try {
        const r = await api<OtpSent & { ok: boolean }>("/api/auth/otp/request", { body: { contact: value } });
        setSent({ contact: r.contact, channel: r.channel, expiresInSec: r.expiresInSec, devCode: r.devCode });
        setCode("");
        setCooldown(RESEND_COOLDOWN_SEC);
        return true;
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Gagal mengirim kode. Periksa koneksi lalu coba lagi.");
        return false;
      } finally {
        setRequesting(false);
      }
    },
    [contact],
  );

  const verify = useCallback(
    async (value: string, name?: string): Promise<SessionUser | null> => {
      if (!sent) return null;
      if (!/^\d{4}$/.test(value)) {
        setError("Masukkan 4 digit kode OTP.");
        return null;
      }
      setVerifying(true);
      setError(null);
      try {
        const r = await api<{ ok: boolean; user: SessionUser }>("/api/auth/otp/verify", {
          body: { contact: sent.contact, code: value, ...(name ? { name } : {}) },
        });
        return r.user;
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Verifikasi gagal. Coba lagi.");
        setCode("");
        return null;
      } finally {
        setVerifying(false);
      }
    },
    [sent],
  );

  const back = useCallback(() => {
    setSent(null);
    setCode("");
    setError(null);
  }, []);

  return { contact, setContact, sent, code, setCode, requesting, verifying, error, setError, cooldown, request, verify, back };
}

export type OtpFlow = ReturnType<typeof useOtpFlow>;
