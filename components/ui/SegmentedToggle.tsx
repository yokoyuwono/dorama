"use client";
import { cn } from "@/lib/format";
import { Icon } from "./Icon";

/** Pill segmented control (Pricing Eceran/Tahunan, Masuk/Daftar, ...). Keyboard: ← → */
export function SegmentedToggle<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
}: {
  options: Array<{ value: T; label: string; icon?: string; badge?: string }>;
  value: T;
  onChange: (v: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={cn("inline-flex items-center gap-1 p-1 rounded-full bg-light-surface-container border border-light-outline", className)}>
      {options.map((o, i) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            type="button"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                const next = options[(i + (e.key === "ArrowRight" ? 1 : -1) + options.length) % options.length];
                onChange(next.value);
                (e.currentTarget.parentElement?.querySelectorAll("button")[options.indexOf(next)] as HTMLButtonElement)?.focus();
              }
            }}
            className={cn(
              "inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-full font-label text-label-md transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary",
              active ? "bg-light-secondary text-light-on-secondary shadow-sm" : "text-light-muted hover:text-light-on-surface",
            )}
          >
            {o.icon ? <Icon name={o.icon} className="text-[18px]" /> : null}
            {o.label}
            {o.badge ? (
              <span className={cn("ml-0.5 px-1.5 py-0.5 rounded-full text-[11px] font-semibold", active ? "bg-light-primary text-light-on-primary" : "bg-lime-soft text-light-on-primary-container")}>
                {o.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
