import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppProviders } from "@/components/providers/AppProviders";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { MockBanner } from "@/components/layout/MockBanner";
import { RefTracker } from "@/components/affiliate/RefTracker";

export const metadata: Metadata = {
  title: {
    default: "KilatAds AI — Bikin Video Iklan UGC Tanpa Sewa Studio",
    template: "%s · KilatAds AI",
  },
  description:
    "Upload 1 foto produk, AI buatkan skrip hook, AI influencer lokal, voiceover & subtitle bahasa Indonesia. Bayar eceran pakai QRIS.",
};

export const viewport: Viewport = { themeColor: "#ffffff", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body className="min-h-dvh flex flex-col bg-light-surface text-light-on-surface font-body antialiased">
        <AppProviders>
          <MockBanner />
          <SiteHeader />
          <RefTracker />
          <main className="flex-1 flex flex-col">{children}</main>
          <SiteFooter />
        </AppProviders>
      </body>
    </html>
  );
}
