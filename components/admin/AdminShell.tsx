"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useSession } from "@/components/providers/SessionProvider";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/format";
import { fmtAmount, useProviders, worstLevel } from "./providerAlerts";

const NAV = [
  { href: "/admin", label: "Ringkasan", icon: "monitoring" },
  { href: "/admin/transaksi", label: "Transaksi", icon: "receipt_long" },
  { href: "/admin/pengguna", label: "Pengguna", icon: "group" },
  { href: "/admin/render", label: "Render", icon: "movie" },
  { href: "/admin/affiliate", label: "Affiliate", icon: "handshake" },
  { href: "/admin/autopilot", label: "Autopilot", icon: "bolt" },
  { href: "/admin/api", label: "Saldo API", icon: "account_balance_wallet" },
];

/** Owner dashboard frame: admin-only gate + section menu. Every /admin page renders inside it. */
export function AdminShell({ children }: { children: ReactNode }) {
  const { user, loading } = useSession();
  const path = usePathname();
  const isAdmin = user?.role === "admin";
  const { data: providers } = useProviders(isAdmin);
  const worst = worstLevel(providers?.providers);
  const lowList = providers?.providers.filter((p) => p.level === "low" || p.level === "critical") ?? [];

  if (loading)
    return (
      <div className="flex-1 flex items-center justify-center py-section text-light-muted" aria-busy="true">
        <Spinner className="text-[28px]" />
      </div>
    );

  if (!user || user.role !== "admin") {
    const loggedOut = !user;
    return (
      <section className="flex-1 flex items-center justify-center px-gutter-md py-section bg-light-surface-card">
        <div className="max-w-[440px] w-full bg-light-surface border border-light-outline rounded-xl p-gutter-xl shadow-sm flex flex-col items-center text-center gap-gutter-md">
          <span className="w-12 h-12 rounded-full bg-light-surface-container text-light-on-surface-container inline-flex items-center justify-center">
            <Icon name={loggedOut ? "lock" : "block"} className="text-[26px]" />
          </span>
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-md text-light-on-surface">Khusus Owner &amp; Admin</h1>
            <p className="font-body text-body-md text-light-muted">
              {loggedOut ? "Masuk dengan email admin untuk membuka dashboard." : "Akun ini tidak punya akses admin."}
            </p>
          </div>
          {loggedOut ? (
            <ButtonLink href={`/masuk?next=${encodeURIComponent(path)}`} size="lg" iconRight="arrow_forward" className="w-full">
              Masuk sebagai Admin
            </ButtonLink>
          ) : (
            <ButtonLink href="/" variant="outline" size="lg" className="w-full">
              Kembali ke Beranda
            </ButtonLink>
          )}
        </div>
      </section>
    );
  }

  return (
    <div className="flex-1 flex flex-col">
      <nav aria-label="Menu admin" className="border-b border-light-outline bg-light-surface sticky top-16 z-20">
        <div className="max-w-[1200px] mx-auto px-gutter-md sm:px-gutter-xl flex gap-1 overflow-x-auto">
          {NAV.map((n) => {
            const active = n.href === "/admin" ? path === "/admin" : path.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "shrink-0 inline-flex items-center gap-1.5 px-3 py-3 border-b-2 font-label text-label-md transition-colors duration-state-change",
                  active ? "border-light-secondary text-light-on-surface" : "border-transparent text-light-muted hover:text-light-on-surface",
                )}
              >
                <Icon name={n.icon} className="text-body-lg" />
                {n.label}
                {n.href === "/admin/api" && worst ? (
                  <span
                    className={cn("w-2 h-2 rounded-full", worst === "critical" ? "bg-light-error" : "bg-amber-500")}
                    aria-label={worst === "critical" ? "saldo kritis" : "saldo menipis"}
                  />
                ) : null}
              </Link>
            );
          })}
        </div>
      </nav>
      {worst ? (
        <div
          role="alert"
          className={cn("border-b", worst === "critical" ? "bg-red-50 border-red-200 text-light-error" : "bg-amber-50 border-amber-200 text-amber-800")}
        >
          <div className="max-w-[1200px] mx-auto px-gutter-md sm:px-gutter-xl py-2.5 flex flex-wrap items-center gap-x-gutter-md gap-y-1">
            <Icon name={worst === "critical" ? "error" : "warning"} fill className="text-body-lg" />
            <p className="flex-1 min-w-[220px] font-body text-body-sm">
              {lowList.map((p, i) => (
                <span key={p.id}>
                  {i ? " · " : ""}
                  Saldo <b className="font-label">{p.label}</b> {p.level === "critical" ? "kritis" : "menipis"}: sisa {fmtAmount(p.unit, p.remaining ?? 0)}
                  {p.videosLeft !== null ? ` (±${p.videosLeft} video)` : ""}
                </span>
              ))}
              . Render bisa gagal jika saldo habis.
            </p>
            {path !== "/admin/api" ? (
              <Link href="/admin/api" className="font-label text-label-md underline underline-offset-2">
                Cek &amp; top up
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
      {children}
    </div>
  );
}
