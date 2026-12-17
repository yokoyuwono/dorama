import Link from "next/link";
import { Logo } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="border-t border-light-outline bg-light-surface-card">
      <div className="max-w-[1200px] mx-auto px-gutter-md sm:px-gutter-xl py-gutter-xl flex flex-col md:flex-row gap-gutter-lg md:items-center md:justify-between">
        <div className="flex flex-col gap-gutter-xs">
          <Logo />
          <p className="font-body text-body-sm text-light-muted">Studio iklan UGC AI untuk UMKM & seller Indonesia. Bayar eceran pakai QRIS.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-gutter-lg gap-y-gutter-sm font-label text-label-md text-light-muted">
          <Link href="/pricing" className="hover:text-light-on-surface">Harga</Link>
          <Link href="/affiliate" className="hover:text-light-on-surface">Program Affiliate</Link>
          <Link href="/project" className="hover:text-light-on-surface">Proyek Saya</Link>
          <Link href="/masuk" className="hover:text-light-on-surface">Masuk</Link>
        </nav>
        <p className="font-body text-body-sm text-light-muted">© {new Date().getFullYear()} KilatAds AI</p>
      </div>
    </footer>
  );
}
