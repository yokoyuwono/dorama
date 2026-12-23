import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/AuthCard";

export const metadata: Metadata = {
  title: "Masuk / Daftar",
  description: "Masuk atau daftar KilatAds AI dengan kode OTP via email atau WhatsApp — tanpa kata sandi.",
};

export default async function MasukPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : null;
  const mode = sp.mode === "daftar" ? "daftar" : "masuk";
  return <AuthCard next={next} initialMode={mode} />;
}
