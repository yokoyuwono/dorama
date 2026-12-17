"use client";
import { useSession } from "@/components/providers/SessionProvider";
import { Icon } from "@/components/ui/Icon";

/** Thin strip reminding that every integration is simulated while MOCK_MODE=true. */
export function MockBanner() {
  const { mockMode } = useSession();
  if (!mockMode) return null;
  return (
    <div className="bg-light-secondary text-light-on-secondary">
      <p className="max-w-[1200px] mx-auto px-gutter-md sm:px-gutter-xl py-1.5 flex items-center justify-center gap-1.5 font-label text-label-sm text-center">
        <Icon name="science" className="text-[15px] text-lime-accent" />
        Mode Mock aktif — AI, QRIS & OTP disimulasikan secara lokal. Tidak ada biaya sungguhan.
      </p>
    </div>
  );
}
