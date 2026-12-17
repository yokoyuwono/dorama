"use client";
import { Icon } from "@/components/ui/Icon";

export const DEMO_ACCOUNTS = [
  { email: "admin@kilatads.local", label: "Admin · Autopilot" },
  { email: "budi@kilatads.local", label: "Affiliate BUDI" },
  { email: "demo@kilatads.local", label: "Seller · 40 kredit" },
];

/** MOCK_MODE only: one-tap demo accounts from the seed. */
export function DemoAccountsHint({ onPick }: { onPick: (email: string) => void }) {
  return (
    <div className="rounded-md border border-dashed border-light-outline-strong bg-light-surface-card p-gutter-sm flex flex-col gap-gutter-xs">
      <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-muted">
        <Icon name="science" className="text-[16px]" />
        Akun demo (mode mock) — ketuk untuk isi otomatis
      </span>
      <div className="flex flex-wrap gap-1.5">
        {DEMO_ACCOUNTS.map((a) => (
          <button
            key={a.email}
            type="button"
            onClick={() => onPick(a.email)}
            className="inline-flex flex-col items-start px-2.5 py-1 rounded-md border border-light-outline bg-light-surface hover:border-light-outline-strong text-left transition-colors duration-state-change"
          >
            <span className="font-label text-label-sm text-light-on-surface">{a.email}</span>
            <span className="font-body text-[11px] leading-4 text-light-muted">{a.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
