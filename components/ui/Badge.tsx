import type { ReactNode } from "react";
import { cn } from "@/lib/format";
import { Icon } from "./Icon";

export type BadgeTone = "neutral" | "lime" | "dark" | "success" | "warning" | "error" | "info";
const tones: Record<BadgeTone, string> = {
  neutral: "bg-light-surface-card border-light-outline text-light-muted",
  lime: "bg-lime-soft border-lime-hover/40 text-light-on-primary-container",
  dark: "bg-light-secondary border-light-secondary text-light-on-secondary",
  success: "bg-emerald-50 border-emerald-200 text-emerald-deep",
  warning: "bg-amber-50 border-amber-200 text-amber-700",
  error: "bg-red-50 border-red-200 text-light-error",
  info: "bg-sky-50 border-sky-200 text-sky-700",
};

export function Badge({ tone = "neutral", icon, children, className }: { tone?: BadgeTone; icon?: string; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-label text-label-sm", tones[tone], className)}>
      {icon ? <Icon name={icon} className="text-[14px]" /> : null}
      {children}
    </span>
  );
}
