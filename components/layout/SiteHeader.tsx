"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logo } from "./Logo";
import { Icon } from "@/components/ui/Icon";
import { Button, ButtonLink } from "@/components/ui/Button";
import { useSession } from "@/components/providers/SessionProvider";
import { useProviders, worstLevel } from "@/components/admin/providerAlerts";
import { useUI } from "@/components/providers/UIProvider";
import { cn, maskContact } from "@/lib/format";

const NAV = [
  { href: "/", label: "Buat Iklan AI", match: (p: string) => p === "/" || p.startsWith("/preview") },
  { href: "/#gaya-populer", label: "Template UGC", match: () => false },
  { href: "/pricing", label: "Harga", match: (p: string) => p.startsWith("/pricing") },
  { href: "/affiliate", label: "Affiliate", match: (p: string) => p.startsWith("/affiliate") },
];

/** Shared top navbar — exact shell parity with the Stitch screens, plus credits pill & mobile menu. */
export function SiteHeader() {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const { user, loading, logout } = useSession();
  const { openCreditCheck } = useUI();
  // Owner only: a dot on "Dashboard" when an AI provider balance runs low (same poll as the admin banner).
  const apiAlert = worstLevel(useProviders(user?.role === "admin").data?.providers);
  const alertDot = apiAlert ? (
    <span
      className={cn("inline-block w-2 h-2 rounded-full align-middle ml-1.5", apiAlert === "critical" ? "bg-light-error" : "bg-amber-500")}
      aria-label={apiAlert === "critical" ? "saldo API kritis" : "saldo API menipis"}
    />
  ) : null;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const nav = [
    ...NAV,
    ...(user ? [{ href: "/project", label: "Proyek Saya", match: (p: string) => p.startsWith("/project") }] : []),
    ...(user?.role === "admin" ? [{ href: "/admin", label: "Dashboard", match: (p: string) => p.startsWith("/admin") }] : []),
  ];

  return (
    <header className="sticky top-0 z-30 bg-light-surface/95 backdrop-blur border-b border-light-outline">
      <div className="max-w-[1200px] mx-auto px-gutter-md sm:px-gutter-xl h-16 flex items-center justify-between gap-gutter-lg">
        <Logo />

        <nav aria-label="Navigasi Utama" className="hidden lg:flex items-center gap-gutter-xl">
          {nav.map((n) => {
            const active = n.match(pathname);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "font-label text-label-lg transition-colors duration-state-change",
                  active ? "text-light-on-surface" : "text-light-muted hover:text-light-on-surface",
                )}
              >
                {n.label}
                {n.href === "/admin" ? alertDot : null}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-gutter-sm sm:gap-gutter-md">
          {user ? (
            <>
              <button
                type="button"
                onClick={openCreditCheck}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-lime-soft border border-lime-hover/40 font-label text-label-md text-light-on-primary-container hover:bg-light-primary transition-colors duration-state-change"
                aria-label={`Saldo ${user.credits} kredit — cek riwayat`}
              >
                <Icon name="toll" fill className="text-[18px]" />
                <span className="tabular-nums">{user.credits}</span>
                <span className="hidden sm:inline">Kredit</span>
              </button>
              <div className="relative hidden sm:block" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-haspopup="menu"
                  aria-label="Menu akun"
                  aria-expanded={menuOpen}
                  className="w-9 h-9 rounded-full bg-light-secondary text-light-on-secondary inline-flex items-center justify-center font-label text-label-lg"
                >
                  {user.name || user.email ? (user.name || user.email)!.slice(0, 1).toUpperCase() : <Icon name="person" fill className="text-[20px]" />}
                </button>
                {menuOpen ? (
                  <div role="menu" className="absolute right-0 mt-2 w-60 rounded-md border border-light-outline bg-light-surface shadow-lg p-1.5 animate-pop-in">
                    <div className="px-3 py-2 border-b border-light-outline mb-1">
                      <p className="font-label text-label-lg text-light-on-surface truncate">{user.name || "Akun KilatAds"}</p>
                      <p className="font-body text-body-sm text-light-muted truncate">{maskContact(user.email || user.whatsapp || "")}</p>
                    </div>
                    {[
                      { href: "/project", icon: "movie", label: "Proyek Saya" },
                      { href: "/affiliate", icon: "handshake", label: "Dashboard Affiliate" },
                      { href: "/pricing", icon: "add_card", label: "Top Up Kredit" },
                    ].map((i) => (
                      <Link key={i.href} role="menuitem" href={i.href} onClick={() => setMenuOpen(false)} className="flex items-center gap-2 px-3 py-2 rounded font-label text-label-md text-light-on-surface hover:bg-light-surface-container">
                        <Icon name={i.icon} className="text-[18px] text-light-muted" />
                        {i.label}
                      </Link>
                    ))}
                    <button
                      role="menuitem"
                      type="button"
                      onClick={async () => {
                        setMenuOpen(false);
                        await logout();
                        router.push("/");
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded font-label text-label-md text-light-error hover:bg-red-50"
                    >
                      <Icon name="logout" className="text-[18px]" />
                      Keluar
                    </button>
                  </div>
                ) : null}
              </div>
            </>
          ) : (
            <>
              <button type="button" onClick={openCreditCheck} className="hidden sm:inline font-label text-label-lg text-light-on-surface hover:text-light-muted transition-colors duration-state-change">
                Cek Kredit
              </button>
              <Link href={`/masuk?next=${encodeURIComponent(pathname)}`} className="hidden sm:inline font-label text-label-lg text-light-on-surface hover:text-light-muted transition-colors duration-state-change">
                Masuk
              </Link>
              {!loading ? (
                <ButtonLink href={pathname === "/" ? "/#prompt-studio" : "/"} variant="dark" size="md" className="hidden sm:inline-flex">
                  Coba Gratis
                </ButtonLink>
              ) : null}
            </>
          )}
          <button
            type="button"
            className="lg:hidden relative w-9 h-9 rounded-full inline-flex items-center justify-center text-light-on-surface hover:bg-light-surface-container"
            aria-label={mobileOpen ? "Tutup menu" : "Buka menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
          >
            <Icon name={mobileOpen ? "close" : "menu"} className="text-[22px]" />
            {apiAlert && !mobileOpen ? (
              <span className={cn("absolute top-1 right-1 w-2 h-2 rounded-full", apiAlert === "critical" ? "bg-light-error" : "bg-amber-500")} aria-hidden="true" />
            ) : null}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="lg:hidden border-t border-light-outline bg-light-surface animate-fade-in">
          <nav aria-label="Navigasi Mobile" className="max-w-[1200px] mx-auto px-gutter-md py-gutter-sm flex flex-col">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setMobileOpen(false)} className="py-3 border-b border-light-outline last:border-0 font-label text-label-lg text-light-on-surface">
                {n.label}
                {n.href === "/admin" ? alertDot : null}
              </Link>
            ))}
            <div className="flex gap-gutter-sm py-gutter-md">
              <Button variant="outline" className="flex-1" icon="toll" onClick={() => { setMobileOpen(false); openCreditCheck(); }}>
                Cek Kredit
              </Button>
              {user ? (
                <Button variant="ghost" className="flex-1" icon="logout" onClick={async () => { setMobileOpen(false); await logout(); router.push("/"); }}>
                  Keluar
                </Button>
              ) : (
                <ButtonLink href="/masuk" variant="dark" className="flex-1" onClick={() => setMobileOpen(false)}>
                  Masuk
                </ButtonLink>
              )}
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
