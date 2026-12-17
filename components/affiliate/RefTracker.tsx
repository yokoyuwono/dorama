"use client";
/**
 * Captures ?ref=KODE on any page (mounted once in the root layout):
 * POST /api/affiliate/click once per tab session (sessionStorage guard) so the server sets the
 * 30-day ref cookie + records a referral click, then strips `ref` from the URL.
 */
import { Suspense, useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useToast } from "@/components/providers/ToastProvider";

const STORAGE_PREFIX = "ka_ref_tracked:";

function stripRefParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("ref")) return;
  url.searchParams.delete("ref");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

function RefTrackerInner() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const toast = useToast();
  const ref = searchParams.get("ref");

  useEffect(() => {
    if (!ref) return;
    const code = ref.trim().toUpperCase().slice(0, 40);
    if (!code) return stripRefParam();
    const key = STORAGE_PREFIX + code;
    let already = false;
    try {
      already = sessionStorage.getItem(key) === "1";
      sessionStorage.setItem(key, "1");
    } catch {
      /* private mode: just track */
    }
    stripRefParam();
    if (already) return;

    fetch("/api/affiliate/click", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, path: pathname || "/" }),
      keepalive: true,
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json().catch(() => null)) as { code?: string; self?: boolean; discountPct?: number } | null;
        if (data && !data.self) {
          toast({
            tone: "success",
            title: `Kode referral ${data.code} aktif`,
            description: `Diskon ${data.discountPct ?? 10}% otomatis terpasang saat checkout QRIS.`,
          });
        }
      })
      .catch(() => {
        try {
          sessionStorage.removeItem(key);
        } catch {
          /* ignore */
        }
      });
  }, [ref, pathname, toast]);

  return null;
}

export function RefTracker() {
  return (
    <Suspense fallback={null}>
      <RefTrackerInner />
    </Suspense>
  );
}
